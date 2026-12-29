# موصل مقص مع Claude

يخلي تطبيق Claude يتحكم في مقص المفتوح عندك، من حسابك في Claude وبدون مفتاح.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/wadhahbashaaib-cpu/maqass/tree/main/connector)

1. اضغط الزر، وسجّل في Cloudflare، وكمّل التركيب.
2. انسخ العنوان اللي ينتهي بـ `workers.dev`.
3. في مقص: المساعد، ثم «كلود الذهبي»، والصق العنوان واضغط «اربط».
4. انسخ رابطك السري، وأضفه في [صفحة الموصلات في Claude](https://claude.ai/customize/connectors) (Add custom connector، ثم No sign-in).

**الخصوصية:** كل مستخدم له رابط سري يصنعه متصفحه، واللي معه الرابط يقدر يتحكم في مقص حقه، فلا تنشره. الموصل يحفظ آخر وصف للمشروع والتعديلات المنتظرة يوماً واحداً. ملفات الفيديو والصوت ما تمر عليه، وتمر عليه اللقطات اللي يطلبها Claude بدون ما تنحفظ.

للتجربة على جهازك: `npm install` ثم `npm run dev`.
