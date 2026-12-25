# Firestore Security Specification

## Data Invariants
1. Global default-deny catch-all at root forbids arbitrary collections and operations.
2. Only verified Google Admin emails (`ducvantran25121993@gmail.com` or `tranduc474@gmail.com` with `email_verified == true`) can create, update, or delete `/posts`, `/deleted_posts`, `/meta/blog_sync`, and `/blog_images`.
3. Every document ID (`postId`, `slugId`, `docId`, `imageId`) must satisfy `isValidId` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. `/blog_images/{imageId}` strictly enforces schema keys (`id`, `mimeType`, `dataBase64`, `width`, `height`, `byteSize`, optional `createdAt`), image MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), bounded dimensions (`1..2000`), bounded byteSize (`1..110000`), and bounded base64 payload (`<= 150000` chars).
5. `/blog_images/{imageId}` allows `get` only by exact valid ID (for public image serving via `/api/blog-sync?img={imageId}`), and restricts `list` strictly to `isAdmin()` to block unauthenticated scraping of the image catalog.
6. `/post_ratings/{postId}` only allows single-document `get` (no `list`) and only accepts atomic creates (`ratingCount == 1`, `totalStars in 1..5`) or +1 increments (`ratingCount == existing().ratingCount + 1`, `totalStars - existing().totalStars in 1..5`) paired atomically via `existsAfter` + `getAfter` with an unused `/post_rating_votes/{voteHash}` document whose `stars` matches the delta and `postId` matches `postId`.
7. `/post_rating_votes/{voteHash}` forbids all `read`, `update`, and `delete` operations so duplicate browser votes fail and voter hashes cannot be scraped.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated create on `/blog_images/evil` -> PERMISSION_DENIED.
2. Unverified-email admin spoof (`email_verified: false`) writing `/blog_images/img1` -> PERMISSION_DENIED.
3. Non-admin authenticated user writing `/blog_images/img1` -> PERMISSION_DENIED.
4. Ghost/shadow field injection (`isAdmin: true`) on `/blog_images/img1` -> PERMISSION_DENIED (`hasOnly`).
5. Oversized `dataBase64` (`> 150000` chars) -> PERMISSION_DENIED.
6. Oversized `byteSize` (`> 110000` bytes) -> PERMISSION_DENIED.
7. Disallowed MIME type (`text/html` or `image/svg+xml`) -> PERMISSION_DENIED.
8. Invalid path variable `imageId` (`../etc` or `> 128` chars) -> PERMISSION_DENIED.
9. Missing required field (`dataBase64` omitted on create) -> PERMISSION_DENIED.
10. Unauthenticated `list` query on `/blog_images` or `/post_ratings` -> PERMISSION_DENIED.
11. Unauthenticated write to `/meta/blog_sync` -> PERMISSION_DENIED.
12. Ghost field injection on `/posts/{postId}` or rating inflation (`ratingCount + 10` / `totalStars + 50` / duplicate `voteHash` / mismatched `vote.stars`) -> PERMISSION_DENIED.

