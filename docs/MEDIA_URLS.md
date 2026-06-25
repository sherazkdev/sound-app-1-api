# Media URLs

Uploaded media files live under `public/uploads`, but media URL values saved in MongoDB and returned by the API are full public URLs.

## Storage

Sound files are saved on disk under:

```text
public/uploads/sounds/{categorySlug}/{uuid}.{ext}
```

Next.js serves those files from:

```text
/uploads/sounds/{categorySlug}/{uuid}.{ext}
```

The relative path is only an internal file path. It is still used for `fileName`, deletion, and filesystem lookup.

## Database And API Contract

`Sound.url` must be an absolute public URL built from `NEXT_PUBLIC_APP_URL`:

```json
{
  "url": "<NEXT_PUBLIC_APP_URL>/uploads/sounds/ocean/file.mp3",
  "fileName": "ocean/file.mp3"
}
```

For legacy records that still contain `/uploads/...`, API formatters return the absolute URL form. Existing absolute `http://` or `https://` URLs are returned unchanged and are not prefixed again.

## Environment

`NEXT_PUBLIC_APP_URL` is required:

```env
NEXT_PUBLIC_APP_URL="https://your-app-origin"
```

It must include `http://` or `https://`, must include a host, and must not include a query string or hash. If it is missing or invalid, uploads and media URL formatting fail with a clear error instead of saving an incorrect URL.

## URL Joining Rules

Use the helpers in `src/lib/sound-url.ts`:

```ts
buildPublicMediaUrl("/uploads/sounds/ocean/file.mp3");
// <NEXT_PUBLIC_APP_URL>/uploads/sounds/ocean/file.mp3

buildPublicMediaUrl("https://already-public.test/uploads/sounds/ocean/file.mp3");
// unchanged
```

The helper trims trailing slashes from the base URL and normalizes leading slashes on paths, so duplicate slashes are not introduced.

## Dashboard

The admin dashboard uses the API `url` value directly for playback and copy URL actions. Copied URLs should open directly in the browser.

## Troubleshooting

| Symptom | Likely cause | Fix |
|--------|--------------|-----|
| Upload fails with `NEXT_PUBLIC_APP_URL` error | Missing or invalid env var | Set `NEXT_PUBLIC_APP_URL` to the public app origin |
| Copied sound URL 404s | File missing from `public/uploads/sounds` | Re-upload the sound or restore the file |
| URL contains `/uploads/uploads/...` | Malformed stored path | Re-save via upload; formatters normalize legacy paths |
| Audio will not seek | Static file headers missing | Check `next.config.ts` upload headers |

## Verify A File

```powershell
Get-ChildItem -Path public/uploads/sounds -Recurse
```

Then open the saved `Sound.url` value from MongoDB or the API response in a browser.
