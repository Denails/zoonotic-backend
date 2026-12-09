# Connect the web app and put the demo online (version 3.1)

The v4.1 prototype (the web app) is inside the backend, so it all runs as one
program. Open the server's address and the web app opens. It talks to the API
on the same server. Version 3 adds the nurse and Co-Admin screens.

There are three parts:

- **Part A**: update your laptop (do this once).
- **Part B**: a free public link from your laptop, for testing. No account,
  no card. It only works while the laptop is on.
- **Part C**: a free server that stays on (Oracle Cloud), for the prototype
  showing.

What is connected to the database so far:

| Screen | Data |
|---|---|
| Sign in | server accounts (demo password `Password123!`) |
| Data Upload (Admin) | checked and stored on the server |
| Model Training (Admin) | trained on the server with Python XGBoost + SHAP |
| Risk Map & XAI (Admin, Co-Admin, Nurse) | latest published prediction, all SHAP values |
| Early warnings | send / dismiss; staff see the ones sent to them on their risk map |
| Admin dashboard | the risk card only |
| Patients (Nurse, Co-Admin) | register, edit, portal account |
| New case | rabies exposure, leptospirosis, salmonellosis: submit or save a draft (category, schedule and classification are worked out on the server) |
| My Cases / Cases & verification | submit, verify, return |
| Vaccinations | mark given, undo, missed, remind, reschedule (vaccine stock is still sample data) |
| Nurse dashboard | doses and cases |
| Leptospirosis and Salmonellosis screens | the case list; lab results and follow-ups added there are not saved yet |
| Transfers, monthly reports, centers, accounts, disease module, symptom checker, patient portal, activity log | **still the sample data in the browser.** A grey note at the top of these screens says so. |

---

## Part A. Update your laptop (once)

1. If `php artisan serve` is running, click its window and press **Ctrl+C**.
2. Right-click `zoonotic-backend-v3.1.zip`, **Extract All…**, and set the folder
   to `D:\Thesis`. When Windows asks, choose **Replace the files in the
   destination**. Your `web\.env`, `web\vendor` and `ml\.venv` stay as they
   are (the zip does not have them).
3. **Skip this step if you already did it for version 2.** Open
   `D:\Thesis\zoonotic-backend\web\.env` in Notepad and change these
   two things, then save (Ctrl+S):
   - change `QUEUE_CONNECTION=database` to `QUEUE_CONNECTION=sync`
     (training then runs while the page waits, a few seconds)
   - add a new line: `DEMO_ACCOUNTS_ON_LOGIN=true`
4. Open the **XAMPP Control Panel** and click **Start** next to **MySQL**.
5. Open **Command Prompt** and type these one at a time:

   ```
   cd /d D:\Thesis\zoonotic-backend\web
   php artisan config:clear
   php artisan migrate:fresh --seed
   php artisan ml:demo
   php artisan serve
   ```

   `migrate:fresh --seed` puts back the demo data (anything you typed in
   while testing is deleted). `ml:demo` trains the models and publishes the
   risk map. It should print:

   ```
   ANIMAL_BITE: model v1 trained and active (accuracy 0.622, F1 0.497)
   ANIMAL_BITE: risk map for 2026-07 published, 3 early warning(s)
   LEPTOSPIROSIS: model v1 trained and active (accuracy 0.949, F1 0.487)
   LEPTOSPIROSIS: risk map for 2026-10 published, 0 early warning(s)
   ```

6. Open **http://127.0.0.1:8000** in Chrome or Edge. The left side of the
   sign-in page says *"Prototype connected to the server"*. Click **Admin
   cho.admin**, then **Sign in**.
7. Try the main feature:
   - **Risk Map & XAI**: the map, the 3 early warnings, the SHAP reasons.
   - **Data Upload**: click **Sample with mistakes**, then choose that
     downloaded file in **File**. The server lists the mistakes. Click
     **Apply suggested barangay names**, then **Publish**.
   - **Model Training**: click **Train model**, wait a few seconds, check the
     results, then click **Use this model**. The risk map updates.
   - Sign out, sign in as **centera.nurse**, open **Risk Map**: the warning
     you sent shows as *Sent*.
8. Try the nurse screens (still signed in as **centera.nurse**):
   - **Patients**, **+ Register patient**: a patient younger than 18 needs a
     guardian. The new patient gets a number like `P-2026-00005`.
   - **New case**, **Rabies exposure**: fill it from the top, then **Submit for
     verification**. The server works out the category and the dose schedule.
   - **Vaccinations**: **Mark given**, **Missed**, **Remind**, **Reschedule**.
     In this prototype a reminder text is written to
     `web\storage\logs\laravel.log` instead of being sent to a phone.
   - Sign out, sign in as **centera.owner**, open **Cases & verification**:
     **Verify** or **Return to nurse**.

Next time: start MySQL in XAMPP, then run `php artisan serve` in the `web`
folder (or double-click the starter in Part B).

---

## Part B. Free public link from your laptop (Cloudflare quick tunnel)

Anyone with the link can open the demo while your laptop is on and both
windows stay open. The link is new every time you start it.

1. Download **cloudflared** (Cloudflare's own program):
   https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
2. Rename the downloaded file to `cloudflared.exe` and move it into
   `D:\Thesis\zoonotic-backend` (the same folder as
   `start-demo-windows.bat`).
3. XAMPP Control Panel: **Start** MySQL.
4. Double-click `D:\Thesis\zoonotic-backend\start-demo-windows.bat`.
   Two black windows open ("Zoonotic server" and "Public link") and the
   demo opens in your browser.
5. In the **Public link** window, find the line with
   `https://something-random.trycloudflare.com`. That is the link to send.
   It can take 10 to 20 seconds to work the first time.

If Windows shows "Windows protected your PC", click **More info**, then
**Run anyway**.

The same without the .bat file (two Command Prompt windows):

```
cd /d D:\Thesis\zoonotic-backend\web
php artisan serve
```

```
D:\Thesis\zoonotic-backend\cloudflared.exe tunnel --url http://127.0.0.1:8000
```

Good to know:
- Set the laptop not to sleep while you test (Settings, System, Power).
- `php artisan serve` answers one request at a time. It is fine for a few
  testers. For a room full of people at once, use Part C.
- To stop: close both black windows.

---

## Part C. Free server that stays on (Oracle Cloud Always Free)

About an hour the first time. Oracle asks for a credit or debit card to check
who you are. It says Always Free resources are not charged. If your card is
refused, use Part B for the showing.

### C1. Account

1. Sign up at https://signup.cloud.oracle.com/
2. **Home region**: choose **Singapore** (closest). It cannot be changed
   later.

### C2. Create the server

1. Menu (☰), **Compute**, **Instances**, **Create instance**.
2. Name: `zoonotic-demo`.
3. **Image**: Change image, **Canonical Ubuntu**, version **24.04**.
4. **Shape**: Change shape, **Ampere**, `VM.Standard.A1.Flex`, 1 OCPU and
   6 GB memory (it says *Always Free-eligible*).
   If it says *out of capacity*, pick **Specialty and previous generation**,
   `VM.Standard.E2.1.Micro` instead (also free; only 1 GB memory, the
   script adds swap so it still works, training just takes longer).
5. **Networking**: keep *Create new virtual cloud network* and *Assign a
   public IPv4 address*.
6. **SSH keys**: *Generate a key pair for me*, then **Save private key**.
   Save it as `D:\Thesis\oracle-key.key`.
7. **Create**. Wait until it says **Running**, then copy the **Public IP
   address** (for example `152.69.10.20`). Below it is written `YOUR_IP`.

### C3. Open the web ports in Oracle's network

1. On the instance page, under **Primary VNIC**, click the **Subnet** link.
2. Open **Security Lists** (or the *Security* tab), then **Default Security
   List**, then **Add Ingress Rules**.
3. Source CIDR `0.0.0.0/0`, IP Protocol `TCP`, Destination Port Range
   `80,443`. Click **Add Ingress Rules**.

### C4. Copy the zip to the server

In Command Prompt on your laptop (Windows 10 and 11 have `ssh` and `scp`):

```
cd /d D:\Thesis
icacls oracle-key.key /inheritance:r
icacls oracle-key.key /grant:r "%USERNAME%":R
scp -i oracle-key.key zoonotic-backend-v3.1.zip ubuntu@YOUR_IP:~
ssh -i oracle-key.key ubuntu@YOUR_IP
```

The two `icacls` lines stop the error *"Permissions for 'oracle-key.key' are
too open"*. The first time, ssh asks *"Are you sure you want to continue
connecting"*: type `yes`.

### C5. Install everything (one script)

You are now on the server (the prompt shows `ubuntu@zoonotic-demo`):

```
sudo apt-get update
sudo apt-get install -y unzip
unzip zoonotic-backend-v3.1.zip
cd zoonotic-backend
sudo bash deploy/setup-ubuntu.sh
```

It takes 10 to 20 minutes. It installs nginx, MySQL 8, PHP 8.3 and Python,
creates the database with a random password, loads the demo data, trains the
models, and opens the ports in the server's own firewall. At the end it
prints `Done. Open: http://YOUR_IP`. Open that address.

### C6. Free https name (recommended for the showing)

Browsers mark a sign-in page on plain `http://` as *Not secure*. A free name
fixes that:

1. Go to https://www.duckdns.org and sign in (GitHub or Google).
2. Add a sub domain, for example `zoonotic-gensan`, type `YOUR_IP` in
   *current ip* and click **update ip**.
3. On the server:

   ```
   cd ~/zoonotic-backend
   sudo DOMAIN=zoonotic-gensan.duckdns.org EMAIL=your-email-here bash deploy/setup-ubuntu.sh
   ```

   Then open **https://zoonotic-gensan.duckdns.org**.

### C7. Later

- **New version**: copy the new zip with `scp` (C4), then on the server
  `unzip -o zoonotic-backend-v3.1.zip` and run the script again. It keeps the
  database.
- **Back to the demo data**: `sudo RESEED=1 bash deploy/setup-ubuntu.sh`
- **Before sharing the link widely**: anyone who has the link can sign in
  with the demo accounts. To hide the demo buttons, on the server edit
  `/var/www/zoonotic/web/.env`, set `DEMO_ACCOUNTS_ON_LOGIN=false`, then run
  `cd /var/www/zoonotic/web && sudo -u www-data php artisan config:cache`.
- **Errors**: `/var/www/zoonotic/web/storage/logs/laravel.log`

---

## If something does not work

| What you see | Fix |
|---|---|
| Sign-in page says *"Data is saved only in this browser"* | The page was opened without the server (from the file, or another address). Open http://127.0.0.1:8000 while `php artisan serve` runs. |
| *Cannot reach the server* | The "Zoonotic server" window was closed. Start it again. |
| Training stops with *The ML package did not answer* | `ML_PYTHON` in `web\.env` is wrong. It must be `D:\Thesis\zoonotic-backend\ml\.venv\Scripts\python.exe`. |
| Training or Predict stops with *WinError 10106: The requested service provider could not be loaded or initialized* | Fixed in version 3.1 (`web\app\Services\Ml\MlRunner.php`): `php artisan serve` did not pass the Windows system variables to Python. Replace that file, then start `php artisan serve` again. |
| Training waits forever | `QUEUE_CONNECTION` is still `database`. Set it to `sync` (Part A step 3) and run `php artisan config:clear`. |
| *The server had a problem (error 500)* | The reason is at the bottom of `web\storage\logs\laravel.log`. |
| The trycloudflare link shows an error page | One of the two windows was closed, or the laptop slept. Start again; the link changes. |
| Oracle: the address does not open | Check C3 (ingress rule for port 80). The script already opens the server's own firewall. |
