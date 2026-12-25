PASSKEY 30 MINUTE UPDATE
========================
1. Admin jab Withdrawal APPROVE karta hai (ya approved withdrawal par SAVE PASSKEY dabata hai),
   to wo passkey user ke Dashboard ke "APPROVED WITHDRAWAL PASSKEYS" mein 30 minute ke liye show hoti hai.
2. Dashboard par countdown ("Expires in mm:ss") aur Copy icon hai.
3. 30 minute baad passkey Dashboard se khud hat jati hai. Expiry server ke time se check hoti hai.
4. Admin panel ke approved withdrawal card mein dikhta hai ke passkey Dashboard par kitni der aur visible hai, ya EXPIRED. Record aur passkey admin mein wese hi rehte hain.
5. Passkey account mein ACTIVE rehti hai, sirf Dashboard ki is list se hatti hai.

VPS update: purana data.json ka backup banayen, nayi files upload karein (data.json na badlein),
Node server restart karein, browser mein Ctrl + F5 dabayen.

ADMIN PASSKEY BACKUP UPDATE
===========================
1. SAVED BACKUP PASSKEYS ab bulk mein save hoti hain: ek box mein passkeys (har line mein ek), dosre box mein UIDs
   (usi order mein), tier select karein ($100/$300/$500/$1000) aur SAVE ALL dabayen. Ek bar mein 2000 tak.
   UID wala box khali chhor dein to passkeys wale box mein "passkey uid" (space ya comma ke saath) likh sakte hain.
2. "1. SAVED BACKUP PASSKEYS" panel ke andar, save wale form ke neeche, password ka box aur "OPEN SAVED PASSKEYS" button hai.
   Sahi password likh kar OPEN dabayen to isi panel mein saved passkeys khul jati hain. Wahan 4 button hain: $100, $300, $500, $1000.
   Jis par click karein us tier ki passkeys dikhti hain. Lock hone par sirf har tier ki ginti dikhti hai.
   Har row mein Copy, Red nishan hatane (↺) aur Delete (🗑) ke icon hain. Upar right mein ab koi alag box nahi hai.
3. Har passkey ke saath Copy icon hai. Copy karne par wo row RED ho jati hai (server mein save hoti hai, refresh par bhi red rehti hai).
   Galti se copy ho jaye to ↺ button se red nishan hata sakte hain.
4. Viewer 15 minute baad khud lock ho jata hai. 5 galat password ke baad 5 minute ke liye lock ho jata hai.
5. Password server.js mein VAULT_PASSWORD se check hota hai. Badalna ho to VPS par environment variable VAULT_PASSWORD set karein.
6. Admin data mein ab backup passkeys chhupi hoti hain (********). Poori passkey sirf password ke baad viewer mein nazar aati hai.
