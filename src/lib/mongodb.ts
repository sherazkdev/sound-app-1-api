import dns from "dns";
import mongoose from "mongoose";

// Prefer IPv4; helps on Windows when IPv6/DNS ordering causes connection issues.
dns.setDefaultResultOrder("ipv4first");

const FALLBACK_DNS_SERVERS = ["8.8.8.8", "8.8.4.4", "1.1.1.1"];
const LOG_PREFIX = "[mongodb]";

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: {
    conn: typeof mongoose | null;
    promise: Promise<typeof mongoose> | null;
    uri: string | null;
  } | undefined;
}

const cached = global.mongooseCache ?? { conn: null, promise: null, uri: null };

interface ParsedMongoUri {
  username?: string;
  password?: string;
  hostname: string;
  database?: string;
  options: string;
}

function stripEnvQuotes(value: string): string {
  return value.replace(/^["']|["']$/g, "").trim();
}

function parseSrvUri(uri: string): ParsedMongoUri {
  const match = uri.match(
    /^mongodb\+srv:\/\/(?:([^:/@]+)(?::([^@]*))?@)?([^/?]+)(?:\/([^?]*))?(?:\?([\s\S]*))?$/
  );
  if (!match) {
    throw new Error("Invalid mongodb+srv URI format");
  }
  return {
    username: match[1] ? decodeURIComponent(match[1]) : undefined,
    password: match[2] !== undefined ? decodeURIComponent(match[2]) : undefined,
    hostname: match[3],
    database: match[4] || undefined,
    options: match[5] || "",
  };
}

/** Mask credentials for safe logging. */
export function maskMongoUri(uri: string): string {
  return uri.replace(/\/\/([^:@/]+):([^@/]+)@/, "//$1:****@");
}

async function resolveSrv(hostname: string, useFallbackDns: boolean): Promise<dns.SrvRecord[]> {
  const query = `_mongodb._tcp.${hostname}`;
  if (useFallbackDns) {
    const resolver = new dns.promises.Resolver();
    resolver.setServers(FALLBACK_DNS_SERVERS);
    return resolver.resolveSrv(query);
  }
  return dns.promises.resolveSrv(query);
}

async function resolveTxt(hostname: string, useFallbackDns: boolean): Promise<string> {
  try {
    const records = useFallbackDns
      ? await (() => {
          const resolver = new dns.promises.Resolver();
          resolver.setServers(FALLBACK_DNS_SERVERS);
          return resolver.resolveTxt(hostname);
        })()
      : await dns.promises.resolveTxt(hostname);
    return records.map((parts) => parts.join("")).join("&");
  } catch {
    return "";
  }
}

function mergeQueryParams(base: string, extra: string): string {
  const params = new URLSearchParams(extra);
  if (base) {
    for (const part of base.split("&")) {
      if (!part) continue;
      const eq = part.indexOf("=");
      const key = eq >= 0 ? part.slice(0, eq) : part;
      const value = eq >= 0 ? part.slice(eq + 1) : "";
      if (!params.has(key)) {
        params.set(key, value);
      }
    }
  }
  if (!params.has("ssl") && !params.has("tls")) {
    params.set("ssl", "true");
  }
  if (!params.has("authSource")) {
    params.set("authSource", "admin");
  }
  return params.toString();
}

async function convertSrvToStandardUri(srvUri: string, useFallbackDns: boolean): Promise<string> {
  const parsed = parseSrvUri(srvUri);
  const srvRecords = await resolveSrv(parsed.hostname, useFallbackDns);
  const hosts = srvRecords.map((record) => `${record.name}:${record.port}`).join(",");
  const txtOptions = await resolveTxt(parsed.hostname, useFallbackDns);
  const query = mergeQueryParams(parsed.options, txtOptions);

  const auth =
    parsed.username !== undefined
      ? `${encodeURIComponent(parsed.username)}:${encodeURIComponent(parsed.password ?? "")}@`
      : "";
  const path = parsed.database ? `/${parsed.database}` : "";

  return `mongodb://${auth}${hosts}${path}${query ? `?${query}` : ""}`;
}

function isSrvDnsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as NodeJS.ErrnoException;
  return (
    err.code === "ECONNREFUSED" ||
    err.code === "ENOTFOUND" ||
    err.code === "ETIMEOUT" ||
    err.code === "ESERVFAIL" ||
    (typeof err.message === "string" && err.message.includes("querySrv"))
  );
}

async function resolveConnectionUri(): Promise<string> {
  const direct = process.env.MONGODB_URI_DIRECT;
  if (direct) {
    const uri = stripEnvQuotes(direct);
    console.log(`${LOG_PREFIX} Using MONGODB_URI_DIRECT (SRV bypass): ${maskMongoUri(uri)}`);
    return uri;
  }

  const raw = process.env.MONGODB_URI;
  if (!raw) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  const uri = stripEnvQuotes(raw);
  if (!uri.startsWith("mongodb+srv://")) {
    console.log(`${LOG_PREFIX} Connecting with standard URI: ${maskMongoUri(uri)}`);
    return uri;
  }

  const hostname = parseSrvUri(uri).hostname;
  console.log(`${LOG_PREFIX} Resolving Atlas SRV for host: ${hostname}`);

  try {
    await resolveSrv(hostname, false);
    console.log(`${LOG_PREFIX} System DNS SRV lookup OK, using mongodb+srv URI`);
    return uri;
  } catch (systemError) {
    if (!isSrvDnsError(systemError)) {
      throw systemError;
    }

    console.warn(
      `${LOG_PREFIX} System DNS SRV lookup failed (${(systemError as NodeJS.ErrnoException).code ?? "unknown"}); ` +
        `retrying with public DNS (${FALLBACK_DNS_SERVERS.join(", ")}) and converting to standard URI`
    );

    try {
      const standardUri = await convertSrvToStandardUri(uri, true);
      console.log(`${LOG_PREFIX} Resolved standard URI: ${maskMongoUri(standardUri)}`);
      return standardUri;
    } catch (fallbackError) {
      const message =
        fallbackError instanceof Error ? fallbackError.message : String(fallbackError);
      throw new Error(
        `MongoDB Atlas SRV resolution failed. System DNS and fallback DNS both failed. ` +
          `Set MONGODB_URI_DIRECT to a standard mongodb:// connection string from Atlas ` +
          `(Connect → Drivers → Connection string only). Original error: ${message}`
      );
    }
  }
}

async function connectWithUri(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri, {
    bufferCommands: false,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 15000,
    family: 4,
  });
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = (async () => {
      const uri = await resolveConnectionUri();
      cached.uri = uri;

      try {
        console.log(`${LOG_PREFIX} Connecting...`);
        const conn = await connectWithUri(uri);
        console.log(`${LOG_PREFIX} Connected (${conn.connection.host}:${conn.connection.port})`);
        return conn;
      } catch (connectError) {
        const srvUri = stripEnvQuotes(process.env.MONGODB_URI ?? "");
        const canRetry =
          !process.env.MONGODB_URI_DIRECT &&
          srvUri.startsWith("mongodb+srv://") &&
          uri.startsWith("mongodb+srv://") &&
          isSrvDnsError(connectError);

        if (!canRetry) {
          console.error(`${LOG_PREFIX} Connection failed:`, connectError);
          throw connectError;
        }

        console.warn(
          `${LOG_PREFIX} mongodb+srv connect failed (${(connectError as NodeJS.ErrnoException).code ?? "querySrv"}); ` +
            "falling back to standard URI via public DNS"
        );

        const standardUri = await convertSrvToStandardUri(srvUri, true);
        cached.uri = standardUri;
        console.log(`${LOG_PREFIX} Retrying with standard URI: ${maskMongoUri(standardUri)}`);

        try {
          const conn = await connectWithUri(standardUri);
          console.log(`${LOG_PREFIX} Connected via standard URI (${conn.connection.host}:${conn.connection.port})`);
          return conn;
        } catch (retryError) {
          console.error(`${LOG_PREFIX} Connection failed after SRV fallback:`, retryError);
          throw retryError;
        }
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
    global.mongooseCache = cached;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    cached.uri = null;
    global.mongooseCache = cached;
    throw error;
  }
}
