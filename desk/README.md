# The desk

Where posts get written: **https://write.srushtichaukhande.dev**. Nothing on the website links to it. Signing in means
typing a code that is emailed to one address, set once, below.

- `app/`: the page (React and TipTap, adapted from big_feelings_diary)
- `worker/`: a Cloudflare Worker: sign-in, drafts (D1), pictures (KV), publishing (one GitHub commit)
- `shared/`: what both need to agree on

Drafts are private. Publishing builds the post from the newest existing post's design, puts its book on the shelf in
`blog.html`, and commits both with the pictures. GitHub Pages then rebuilds the site, which takes about a minute.

## Setting it up (once)

1. **Email.** In the Cloudflare dashboard, under Compute > Email Service: *Email Sending* > *Onboard Domain* >
   `srushtichaukhande.dev` (it adds a few DNS records by itself). Then *Email Routing* > *Destination Addresses*: add the
   address codes should go to, and click the link Cloudflare emails there. Sending to your own verified address is free.
2. **GitHub token.** github.com > Settings > Developer settings > Fine-grained tokens. Only the `whoami` repo, and only
   *Contents: Read and write*. It lasts a year at most; when it runs out, publishing says so: make another, repeat step 4.
3. **Put it online.** In this folder:
   ```
   npm install
   npx wrangler login
   npm run deploy      # creates the database and picture store; commit the ids it writes into wrangler.jsonc
   npm run migrate
   ```
4. **The two secrets.** Each asks you to paste the value. They never go in a file or in git.
   ```
   npx wrangler secret put OWNER_EMAIL
   npx wrangler secret put GITHUB_TOKEN
   ```

After changing the code: `npm run deploy`. If something misbehaves: `npm run logs`.

## Testing

`npm test` checks rendering and post-building against the site's real files. The full check needs three terminals and
never touches GitHub or sends email:

```
git clone --bare .. /tmp/repo && node test/fake-github.mjs /tmp/repo
npm run build && npx wrangler d1 migrations apply DB --local --persist-to /tmp/state
npx wrangler dev --port 8788 --persist-to /tmp/state --env-file /tmp/dev.env | tee /tmp/desk.log
node test/api.mjs /tmp/desk.log /tmp/repo /tmp/state
```

with `/tmp/dev.env`:

```
OWNER_EMAIL=someone@example.com
GITHUB_TOKEN=test-token
GITHUB_API=http://127.0.0.1:8799/api
SITE_URL=http://127.0.0.1:8799
```

Locally, emails are written to files; `/tmp/desk.log` says where.
