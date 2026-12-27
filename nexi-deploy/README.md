# Running the Receipts version on your server

`actual-nexi.tar.gz` holds the built app and a small Dockerfile. The Dockerfile
takes the official `actualbudget/actual-server:26.12.0` image and replaces only
the app files, so building it on the server takes seconds. The package itself is not in
the repository: build it with `.\nexi-deploy\package.ps1`. Commands for the PC are run
from the root of the repository.

## Install on Unraid

These steps assume the container is called `ActualServer` and keeps its data in
`/mnt/user/appdata/actual-server`. Replace `SERVER` with the server's address.

1. On the PC, copy the package to the server:

   ```powershell
   scp nexi-deploy\actual-nexi.tar.gz root@SERVER:/tmp/
   ```

2. On the server, build the image and back up the data. The backup folder must not
   exist yet:

   ```bash
   mkdir /tmp/actual-nexi-build && tar -xzf /tmp/actual-nexi.tar.gz -C /tmp/actual-nexi-build
   docker build -t actual-nexi:26.12.0 /tmp/actual-nexi-build
   docker stop ActualServer
   cp -a /mnt/user/appdata/actual-server /mnt/user/appdata/actual-server-backup-$(date +%F)
   docker start ActualServer
   ```

3. In Unraid, open **Docker**, then **ActualServer**, then **Edit**. Set
   **Repository** to `actual-nexi:26.12.0` and click **Apply**.

To go back, set **Repository** to `actualbudget/actual-server` and click **Apply**.
Don't use Unraid's update button for this container: the image only exists on the
server. After building a changed package under the same name, click **Edit** and
**Apply** once more.

## Install with Docker Compose

These steps assume Actual runs with Docker Compose. Do them on the server, except
step 2. Replace `/path/to/actual` with the folder that holds your
`docker-compose.yml`.

1. Back up. Stop Actual and copy its data folder (`actual-data` in the standard
   compose file, yours may have another name):

   ```bash
   cd /path/to/actual
   docker compose stop
   cp -a actual-data actual-data.backup
   ```

2. On the PC, copy the package to the server:

   ```powershell
   scp nexi-deploy\actual-nexi.tar.gz USER@SERVER:/tmp/
   ```

3. Build the image:

   ```bash
   mkdir -p ~/actual-nexi && tar -xzf /tmp/actual-nexi.tar.gz -C ~/actual-nexi
   docker build -t actual-nexi:26.12.0 ~/actual-nexi
   ```

4. In `docker-compose.yml`, change only the `image:` line, and note the old value:

   ```yaml
   image: actual-nexi:26.12.0
   ```

5. Start it:

   ```bash
   docker compose up -d
   ```

6. Open Actual and reload the page once or twice, as the browser may still have
   the old version cached. **Receipts** is in the sidebar, below Reports.

If something like Watchtower updates your containers, exclude this one.

## Use

Log in under Receipts with your phone number or email, then the code from Nexi.
The first sync fetches every receipt and takes around five minutes. You can close
the page while it runs. After that, **Sync now** only fetches new ones.

- **Transactions with a receipt** have a small cart icon in the account. Click it
  to see what was bought. On a phone, open the transaction and tap **See receipt**.
- **Items** can be grouped by type, such as dairy or cleaning. Click an item to
  change its type and to see its price history and which store was cheapest.
- **Shopping list** shows what you buy regularly. What you probably need by now is
  selected, and **Copy list** copies it as text.
- **Warranties** keeps track of larger purchases. A reminder appears in Actual,
  when you open it, once a warranty has 30 days left. The length starts at two
  years and can be changed.
- **Upload receipts** adds receipts that aren't in Nexi, such as invoices from an
  email: PDF, JPEG, PNG or WebP, up to 10 MB each. A receipt is linked to the
  transaction with the same amount. File names like `2026-12-24 Zalando 494.00.pdf`
  fill in the date, store and total, so many files can be uploaded at once. Click an
  uploaded receipt to open or delete the file.

## Where the data is

Receipts, the Nexi login tokens, your item types and your warranties are in `server-files/nexi.sqlite` in the data
folder. They are not encrypted, so treat backups of that folder accordingly.
**Disconnect Nexi** in the page menu deletes them all, except the receipts you
uploaded, which are in the same file. Nothing is written to the
budget or to Actual's own databases.

## Go back

Put the old `image:` value back and run `docker compose up -d`. The official
version ignores `nexi.sqlite`, and you can delete that file.

## Update to a newer Actual release

The app files must match the version of the base image, so don't change
`ACTUAL_VERSION` alone. Move the `nexi-receipts` branch onto the new release tag,
set the version in `nexi-deploy/Dockerfile`, run `yarn install`, and then:

```powershell
.\nexi-deploy\package.ps1
```
