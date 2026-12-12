# Firebase setup (one time, about 10 minutes, free, no card)

Once this is done, everyone on your team signs in with Google and sees the same data, on laptop and phone.

> **About the card / payment prompt:** this app uses only **Authentication** and **Firestore**. Both are free on the **Spark** plan with no card.
> Firebase asks for a card only if you click **Upgrade / Blaze**, or open **Storage**, **Functions** or **App Hosting**. Skip all of those.
> If a screen asks you to choose a plan, choose **Spark (no-cost)**.

## 1. Create the project
1. Open https://console.firebase.google.com and sign in with your Gmail.
2. Click **Create a project** (or **Add project**). Name it, for example `jesa-tracker`.
3. Google Analytics: turn it **off**. This avoids extra Google Cloud setup. Click **Create project**.

## 2. Turn on Google sign-in
1. In the left menu, open **Build → Authentication → Get started**.
2. Go to the **Sign-in method** tab, choose **Google**, turn on **Enable**, pick your support email, and click **Save**.
3. Go to the **Settings** tab, then **Authorized domains**, and click **Add domain**. Add your Vercel address, for example `jesa-official.vercel.app`, without `https://`.

## 3. Create the database
1. Open **Build → Firestore Database → Create database**.
   - If you see a choice between **Standard** and **Enterprise** edition, choose **Standard**.
2. Location: choose **asia-south1 (Mumbai)**. You can't change it later.
3. Choose **Start in production mode** and click **Create**.
4. Open the **Rules** tab. Delete everything there and paste in the whole `firestore.rules` file from this folder.
5. In the pasted rules, replace `paste_your_gmail@gmail.com` with your Gmail, in lowercase. To add teammates, put their Gmails on the next lines like this: `, 'name@gmail.com'`.
6. Click **Publish**.

## 4. Connect the app
1. Click the gear icon, then **Project settings → General**. Under **Your apps**, click the web icon **`</>`**.
2. Enter a nickname such as `tracker`. Leave **Firebase Hosting unticked**, because we use Vercel. Click **Register app**.
3. You'll see `const firebaseConfig = { apiKey: "...", ... }`. Copy the 6 values into `js/firebase-config.js`, replacing each `PASTE_...`.

These values are not secret. Every Firebase web app sends them to the browser. Your data is protected by the rules from step 3.

## 5. Deploy and move your data
1. In the terminal, run `vercel --prod`.
2. Open the Vercel link and click **Sign in with Google**.
3. In the old copy (the `index.html` file you used before), go to **Settings → Download backup**.
4. On the Vercel link, go to **Settings → Restore from file** and pick that backup. Your data is now in the cloud.

## Good to know
- **Give someone access:** add their Gmail in the Firestore **Rules** and click **Publish**. **Take access away:** remove their Gmail and publish.
- **Sync status:** the bottom of the sidebar shows ● Synced, ● Saving… or ● Offline. Changes you make offline are uploaded when the internet comes back.
- **Shared computer:** use **Sign out** in the sidebar. It also removes the offline copy from that browser.
- **Opening `index.html` as a file** gives local-only mode, because Google sign-in doesn't work on files. To test on your own computer, run `npx serve` and open `http://localhost:3000`.
- **Settings → Delete all data** deletes the data in the cloud, for everyone. Download a backup before you use it.
- **Free limits (Spark):** 1 GiB storage, 50,000 reads and 20,000 writes a day, which is plenty for this app. If you go over, it just stops for the day. You're never charged on Spark.
