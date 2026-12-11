# DEAD ZONE – Mobile Friendly Firebase Project

මෙම package එකේ Public Website, Member Registration, Email Verification, Login/Forgot Password, Admin Panel, User Panel, Firestore Rules, Storage Rules සහ Cloud Functions ඇතුළත්.

## 1. වැදගත් ආරක්ෂක කරුණු
- User password කිසිම Firestore document එකක save කරන්නේ නැහැ. Firebase Authentication පමණක් password එක හසුරුවනවා.
- Admin කෙනෙකුට user password එක බලන්න බැහැ.
- `YOUR_OWNER_GMAIL@gmail.com` verified account එක පළමු වරට sign in වුණාම Owner Admin ලෙස one-time bootstrap වෙනවා.
- Owner UID එක `system/owner` document එකේ backend එකෙන් lock කරනවා. වෙනත් Admin කෙනෙකුට Owner promote/demote/delete කරන්න බැහැ.
- Owner ට පමණක් වෙනත් Admin කෙනෙකුට Admin permission දෙන්න හෝ ආපසු User role එකට demote කරන්න පුළුවන්.
- Owner account එක delete කරලා නැවත create කරන්න එපා. එවිට UID වෙනස් වෙන නිසා Owner lock එක අහිමි වෙන්න පුළුවන්. Password අමතක වුණොත් Login page එකේ Forgot password භාවිතා කරන්න.
- Service-account JSON/private key එක GitHub එකට හෝ මේ web files වලට කිසිවිටෙක දාන්න එපා.

## 2. Firebase Web Config
`firebase-config.js` open කර Firebase Console → Project settings → General → Your apps → Web app වෙතින් ගන්න Web App config අගයන් පුරවන්න:
- `apiKey`
- `messagingSenderId`
- `appId`

`functions/index.js` හි `OWNER_EMAIL` සහ `admin.js` හි Owner email check එකේ `YOUR_OWNER_GMAIL@gmail.com` වෙනුවට ඔබේ Permanent Owner Gmail ලිපිනය දාන්න. දෙතැනම එකම email එක තිබිය යුතුයි.

Project ID එක `dead-zone-guild` ලෙස දැනට සකසා ඇත. ඔබේ Firebase project එකේ අගයන් වෙනස් නම් ඒවාත් නිවැරදි කරන්න.

## 3. Firebase Authentication
Firebase Console → Authentication → Sign-in method → Email/Password enable කරන්න.
Authentication → Settings → Authorized domains තුළ ඔබේ GitHub Pages domain එක (`YOUR-USERNAME.github.io`) add කරන්න.
Email verification mail යැවීමට Firebase Authentication email template එකත් පරීක්ෂා කරන්න.

## 4. Cloud Functions සහ Rules deploy කිරීම
මෙම registration approval / Owner Admin ක්‍රමය backend Cloud Functions භාවිතා කරනවා. GitHub Pages එකෙන් Functions run කරන්න බැහැ.

Computer එකේ Node.js සහ Firebase CLI install කර project root එකේ terminal open කරන්න:

```bash
npm install -g firebase-tools
firebase login
firebase use dead-zone-guild
cd functions
npm install
cd ..
firebase deploy --only functions,firestore:rules,storage
```

Cloud Functions deploy කිරීමට Firebase project එකට billing-enabled Blaze plan අවශ්‍ය විය හැක. Billing enable කිරීමක් අවශ්‍ය වුණොත් parent/guardian කෙනෙකුගේ උදව් සහ අවසර ලබාගෙන පමණක් කරන්න. කිසිම service-account key එකක් GitHub වෙත upload කරන්න එපා.

## 5. Owner Admin පළමු setup
1. `firebase-config.js` config පුරවලා deploy කරන්න.
2. Firebase Authentication තුළ `YOUR_OWNER_GMAIL@gmail.com` account එක තිබෙන බව තහවුරු කරන්න. නැත්නම් Firebase Console → Authentication → Users තුළ එම email එකෙන් account එක සාදන්න.
3. Owner account එකෙන් `login.html` හෝ `admin.html` හරහා sign in කරන්න.
4. Email verify කරලා නැත්නම් verification email එකෙන් verify කරන්න.
5. `admin.html` වෙත sign in වූ විට verified Owner email එකට `bootstrapOwner` function එක one-time run වී Owner claim එක සකසයි. එය සාර්ථක නොවුණොත් Admin login screen එකේ **First-time Owner Setup** බොත්තම භාවිතා කරන්න.
6. Sign out / sign in කරන්න. Owner Dashboard එක පෙන්විය යුතුයි.

Owner document එක lock වූ පසු වෙනත් UID එකකට Owner access ලබාදෙන්නේ නැහැ. Owner account එක delete/recreate නොකර password reset කරන්න.

## 6. User registration flow
1. User `register.html` open කර නම, email සහ තමන්ගේ password එක ඇතුළත් කරයි.
2. Firebase verification email එකෙන් email verify කරයි.
3. නැවත registration page එකට පැමිණ **I verified my email — send request** ඔබයි.
4. Admin Panel → User Requests තුළ request එක පෙන්වයි.
5. Admin කෙනෙකුට **Approve as User** කළ හැක. **Approve as Admin** සහ Admin promotion/demotion controls පෙනෙන්නේ Permanent Owner Admin ට පමණි.
6. Approved User `login.html` හරහා sign in වුණාම `user.html` වෙත යයි. Admin `admin.html` වෙත යයි.
7. Password අමතක නම් `login.html` → Forgot password භාවිතා කර reset email එක ඉල්ලන්න.

## 7. GitHub Pages publish
`firebase-config.js` ඇතුළු public web files repository root එකට දාන්න. `functions/` folder එක deploy කළ යුත්තේ Firebase CLI හරහායි; GitHub Pages එය execute කරන්නේ නැහැ. `firebase.json`, rules සහ functions source GitHub repository එකේ තැබිය හැකි නමුත් service account/private key එක කිසිවිටෙක commit නොකරන්න.

## 8. Test checklist
- Mobile browser width 360px / 390px / 430px පරීක්ෂා කරන්න.
- Unverified account එකකට approval request යැවිය නොහැකි බව පරීක්ෂා කරන්න.
- User Requests සහ Guild Join Requests වෙනම tabs වල පෙන්වන බව පරීක්ෂා කරන්න.
- Admin කෙනෙකුට වෙනත් Admin promote/demote කළ නොහැකි බව පරීක්ෂා කරන්න.
- Owner ට වෙනත් Admin promote/demote කළ හැකි බව පරීක්ෂා කරන්න.
- Owner account එකට demote/delete controls නොමැති බව පරීක්ෂා කරන්න.
- Password reset email එක ලැබෙන බව පරීක්ෂා කරන්න.

## Notes
- Private Inbox UI එක දැනට placeholder එකක් පමණයි; private messaging backend එක මෙම version එකේ implement කරලා නැහැ.
- Existing Firebase users/Firestore data මේ code එකෙන් delete කරන්නේ නැහැ.
- Existing old admin custom claims තිබේ නම්, Owner setup එකෙන් Owner account එකට `owner:true` claim එකත් ලැබෙනවා.
