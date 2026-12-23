# Shops on their own domain (Enterprise)

An Enterprise shop can open on its own domain (`acme.com.bd`) with its own
landing page. The owner sets the domain in the dashboard; the landing page is
written in code. Everything else is shared: storefront code, Kong, Postgres,
auth, storage, and the dashboard at sheihoise.com.

## How it works

```
acme.com.bd ──► Caddy ──(not a sheihoise.com host)──► enterprise container
                  │                                      │ Host → shop (stores.custom_domain)
                  │ on-demand certificate:               │ "/"     → /acme  (landing page)
                  │ asks app /api/custom-domains/allowed │ "/shop" → /acme/shop
                  ▼                                      ▼
            sheihoise.com ──► app container ──► Kong / Postgres (shared)
                  sheihoise.com/acme/* ──308──► acme.com.bd/* (once live)
```

| Piece | Where |
|---|---|
| Domain, set by the owner | Dashboard: Settings > Own domain (`/dashboard/custom-domain`), saved in `stores.custom_domain` |
| Plan gate | Feature flag `custom_domain`; the migration turns it on for the Enterprise plan |
| DNS check | `src/lib/customDomain/dns.ts`, against `SERVER_PUBLIC_IP` |
| Who has a domain | `src/lib/customDomain/domainIndex.ts`, cached for a minute in each container |
| Routing | `src/proxy.ts` |
| Certificate check for Caddy | `src/app/api/custom-domains/allowed/route.ts` |
| Landing pages | `src/enterprise/<slug>/Landing.tsx`, registered in `src/enterprise/landings.tsx` |
| Container | `docker/docker-compose.enterprise.yml` (service `enterprise`) |
| Caddy | the `on_demand_tls` block and the `https://` catch-all in `docker/volumes/proxy/Caddyfile` |

A domain is **live** while the shop's plan has `custom_domain` and its A
record points only at `SERVER_PUBLIC_IP`, with no AAAA record. While live:
Caddy may get a certificate for it, `sheihoise.com/<slug>/*` redirects to it,
and canonical URLs, the product feed and review links use it. If the DNS
moves away or the plan ends, the shop goes back to `sheihoise.com/<slug>`
within a minute. Nothing has to be undone by hand.

## One-time setup on the VPS

Do these in order, at a quiet time. **`SERVER_PUBLIC_IP` comes last on
purpose**: it is the switch. While it is unset, no domain is ever live, so
nothing redirects away from sheihoise.com and Caddy approves no certificate.
Set it before the enterprise container and Caddy are ready, and a shop whose
DNS already points here would be redirected to a domain that cannot serve yet.

1. **Apply the migration** `supabase/migrations/20261231400000_store_custom_domain.sql`
   (Studio SQL editor or psql, see the `db-migration` skill). The code reads
   the column in its own query and treats a missing column as "no domains",
   so deploying first does not break anything; it just does nothing.
2. **Deploy** (merge to `main`). With `SERVER_PUBLIC_IP` unset, owners can
   already save a domain and see the DNS guide; nothing goes live.
3. **Start the enterprise container** the first time by hand. After this,
   every deploy restarts it:
   ```bash
   cd /root/shei-hoise
   C="docker compose -f docker/docker-compose.yml -f docker/docker-compose.proxy.yml -f docker/docker-compose.enterprise.yml --env-file docker/.env.prod"
   $C up -d --no-build enterprise
   docker ps --format '{{.Names}} {{.Status}}' | grep enterprise   # wait for (healthy)
   ```
4. **Recreate Caddy** so it loads the new Caddyfile (a few seconds without
   HTTPS for every site). The Caddyfile is a single-file bind mount, and
   `git reset` replaces the file, so a `caddy reload` would still see the old
   one:
   ```bash
   $C up -d --no-build --force-recreate caddy
   docker logs --tail 30 shei-hoise-caddy
   curl -sS -o /dev/null -w "%{http_code}\n" https://sheihoise.com/   # 200
   ```
5. **Switch it on.** Set `SERVER_PUBLIC_IP` in `docker/.env.prod` to the
   server's public IPv4 (today `165.99.219.4`; check with
   `dig +short sheihoise.com`), then recreate both containers so they read it:
   ```bash
   $C up -d --no-build app enterprise
   ```
   To switch own domains off again at any time, empty the value and run the
   same command: every shop goes back to sheihoise.com/<slug> within a minute.

## Adding a shop

1. The shop is on the Enterprise plan.
2. The owner enters the domain in **Settings > Own domain** and follows the
   DNS guide on that page (records below). **Check connection** shows what
   DNS says right now.
3. Optional: a landing page made for the shop. Copy `src/enterprise/_template/`
   to `src/enterprise/<slug>/`, write it, and register it in
   `src/enterprise/landings.tsx`. Without one, the shop's normal home page is
   used. Try it locally with
   `ENTERPRISE_SITES=true ENTERPRISE_DEV_SLUG=<slug> pnpm dev` and open
   http://localhost:3000.

## The DNS guide (also shown in the dashboard)

At the registrar (or wherever the domain's nameservers are), usually on a
page called **Advanced DNS**, **DNS Management** or **Manage DNS**:

1. Namecheap: Domain List > Manage > Advanced DNS. GoDaddy: My Products >
   the domain > DNS. Cloudflare: the domain > DNS > Records.
2. Delete the old records for `@` and `www`: any A, AAAA or CNAME, and any
   URL Redirect or parking record.
3. Add:

   | Type | Host | Value | TTL |
   |---|---|---|---|
   | A | `@` | `SERVER_PUBLIC_IP` | Automatic |
   | CNAME | `www` | the domain, e.g. `acme.com.bd` | Automatic |

4. Cloudflare: both records **DNS only** (grey cloud). A proxied record shows
   Cloudflare's IPs, so the check fails and Caddy cannot get a certificate.
5. Wait, then Check connection. Usually minutes, at most 48 hours.

A subdomain (`shop.acme.com.bd`): A record with Host `shop`, no www record.

## Checking from the server

```bash
dig +short acme.com.bd A        # must print only SERVER_PUBLIC_IP
dig +short acme.com.bd AAAA     # must print nothing
docker exec shei-hoise-app wget -qS -O /dev/null "http://127.0.0.1:3000/api/custom-domains/allowed?domain=acme.com.bd"
# HTTP/1.1 200 = Caddy may issue; 404 = not live (plan, DNS, or the domain is not saved)
docker logs --tail 50 shei-hoise-caddy | grep -i acme.com.bd
```

## Notes

- **Logins and carts belong to each domain.** A customer signed in on
  sheihoise.com/acme is not signed in on acme.com.bd.
- **Owners and staff keep using sheihoise.com/dashboard.** On a shop's
  domain, `/dashboard` redirects there.
- **Webhooks** (Pathao, payment gateways) stay registered on sheihoise.com.
- **Address bar.** Storefront links still carry the slug
  (`acme.com.bd/acme/product/x`). They work; clean URLs need the storefront's
  hardcoded `/${storeSlug}/...` links moved to a helper.
- **robots.txt and sitemap.xml** on a shop's domain are still the platform's.
- **First visit** to a newly live domain waits a few seconds for the
  certificate.
