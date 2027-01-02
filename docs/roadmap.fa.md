# نقشهٔ راه محصول Flowminate

[راهنمای فارسی](README.fa.md) · [طرح اولیه](Flowminate-plan.fa.html) · [همهٔ پیشنهادها در GitHub](https://github.com/panahi-projects/flowminate/issues?q=is%3Aissue%20label%3Aenhancement) · [English README](../README.md)

هدف این است که یک تیم بتواند فروش کالا، ارائهٔ خدمات و تمدید اشتراک را برای سه سازمان با یک نسخه از برنامهٔ میزبان پیکربندی کند. برای نمونه، فروشندهٔ کالا موجودی انبار را بررسی می‌کند و شرکت خدماتی همان قسمت را با بررسی ظرفیت تیم جایگزین می‌کند.

این سند ۴۵ پیشنهاد بررسی محصول بر پایهٔ نسخهٔ [`70f7ba1`](https://github.com/panahi-projects/flowminate/tree/70f7ba1) را ثبت می‌کند. در آن نسخه، طراح، فرم‌ساز، پیش‌نویس خصوصی، انتشار، شبیه‌سازی مسیرها، عملیات سفارشی و مسیر خطا وجود دارند. پیشنهادهای زیر روی همان امکانات بنا می‌شوند. برای وضعیت اجرا، معیارهای پذیرش و تصمیم‌های بعدی، پیوند هر پیشنهاد را در GitHub دنبال کنید.

## پنج اولویت محصول

| اولویت | مسئله‌ای که باید حل شود | پیشنهادهای مرتبط |
|---|---|---|
| ۱. نگاشت داده | پاسخ انبار و تعداد تأییدشدهٔ کارشناس، مسیر سفارش را تعیین کنند. | [۲](https://github.com/panahi-projects/flowminate/issues/2) و [۳۴](https://github.com/panahi-projects/flowminate/issues/34) |
| ۲. مدل داده و CRUD | مدیر دو سازمان بتواند سفارش کالا و قرارداد خدمات را با یک نصب تعریف و مدیریت کند. | [۹](https://github.com/panahi-projects/flowminate/issues/9)، [۱۰](https://github.com/panahi-projects/flowminate/issues/10) و [۱۳](https://github.com/panahi-projects/flowminate/issues/13) |
| ۳. نقش و مجوز | هر کاربر فقط وظایف و فیلدهای مجاز خود را ببیند و تغییر دهد. | [۱۹](https://github.com/panahi-projects/flowminate/issues/19)، [۲۱](https://github.com/panahi-projects/flowminate/issues/21) و [۲۲](https://github.com/panahi-projects/flowminate/issues/22) |
| ۴. تست و اشکال‌زدایی | طراح پیش از انتشار ببیند تغییر شرط، کدام نتیجهٔ مورد انتظار را عوض می‌کند. | [۲۷](https://github.com/panahi-projects/flowminate/issues/27)، [۲۸](https://github.com/panahi-projects/flowminate/issues/28) و [۲۹](https://github.com/panahi-projects/flowminate/issues/29) |
| ۵. الگوی اختصاصی هر سازمان | فروشندهٔ نرم‌افزار بتواند نسخهٔ پایه را ارتقا دهد و تغییرات محلی هر مشتری را حفظ کند. | [۴۴](https://github.com/panahi-projects/flowminate/issues/44) |

## ترتیب پیشنهادی توسعه

اولویت نشان‌دهندهٔ ارزش قابلیت برای محصول است. ترتیب فازها به پیش‌نیازهای فنی هم بستگی دارد. برای مثال، الگوهای قابل تنظیم برای هر سازمان به مدل داده، نقش‌ها و مقایسهٔ نسخه‌ها وابسته‌اند. اولویت دو ایدهٔ پایانی و جای هر قابلیت در فازها، پیشنهاد برنامه‌ریزی است.

| فاز | تمرکز | نمونهٔ معیار پایان فاز | موارد |
|---|---|---|---|
| ۱ | جریان داده و شرط‌ها | طراح با انتخاب یک فیلد، منشأ آن و مسیرهای فاقد مقدار را ببیند و با دادهٔ معتبر همان تصمیم را در شبیه‌سازی و اجرای واقعی بگیرد. | [۱](https://github.com/panahi-projects/flowminate/issues/1)، [۲](https://github.com/panahi-projects/flowminate/issues/2)، [۱۵](https://github.com/panahi-projects/flowminate/issues/15)، [۳۴](https://github.com/panahi-projects/flowminate/issues/34) |
| ۲ | مدیریت داده و فرم‌ها | دو سازمان بتوانند مدل‌های متفاوت خود را تعریف کنند، روی رکوردها عملیات انجام دهند و از داده‌های موجود میزبان استفاده کنند. | [۹](https://github.com/panahi-projects/flowminate/issues/9)، [۱۰](https://github.com/panahi-projects/flowminate/issues/10)، [۱۱](https://github.com/panahi-projects/flowminate/issues/11)، [۱۲](https://github.com/panahi-projects/flowminate/issues/12)، [۱۳](https://github.com/panahi-projects/flowminate/issues/13)، [۱۴](https://github.com/panahi-projects/flowminate/issues/14)، [۱۶](https://github.com/panahi-projects/flowminate/issues/16)، [۱۷](https://github.com/panahi-projects/flowminate/issues/17)، [۱۸](https://github.com/panahi-projects/flowminate/issues/18)، [۲۰](https://github.com/panahi-projects/flowminate/issues/20) |
| ۳ | مدیریت سازمانی | دو بازبین برای گرفتن یک کار رقابت کنند و تنها یک نفر مسئول آن شود. کاربر غیرمجاز از طریق API هم نتواند فیلد محافظت‌شده را تغییر دهد. | [۱۹](https://github.com/panahi-projects/flowminate/issues/19)، [۲۱](https://github.com/panahi-projects/flowminate/issues/21)، [۲۲](https://github.com/panahi-projects/flowminate/issues/22)، [۲۳](https://github.com/panahi-projects/flowminate/issues/23)، [۲۴](https://github.com/panahi-projects/flowminate/issues/24)، [۲۵](https://github.com/panahi-projects/flowminate/issues/25)، [۲۶](https://github.com/panahi-projects/flowminate/issues/26) |
| ۴ | شبیه‌سازی و تست | تغییر حد اعتبار روی سناریوهای ذخیره‌شده بازآزمایی شود و نخستین اختلاف مسیر مشخص شود. شاخهٔ اجباری در پوشش تأییدشده محاسبه نشود. | [۲۷](https://github.com/panahi-projects/flowminate/issues/27)، [۲۸](https://github.com/panahi-projects/flowminate/issues/28)، [۲۹](https://github.com/panahi-projects/flowminate/issues/29)، [۳۰](https://github.com/panahi-projects/flowminate/issues/30)، [۳۱](https://github.com/panahi-projects/flowminate/issues/31)، [۳۲](https://github.com/panahi-projects/flowminate/issues/32) |
| ۵ | اجرای پیشرفته | بررسی موازی مالی و فروش تنها یک فاکتور بسازد. با قطع سرویس، ادامه یا جبران عملیات بدون ثبت تکراری ممکن باشد. | [۳](https://github.com/panahi-projects/flowminate/issues/3)، [۴](https://github.com/panahi-projects/flowminate/issues/4)، [۵](https://github.com/panahi-projects/flowminate/issues/5)، [۶](https://github.com/panahi-projects/flowminate/issues/6)، [۷](https://github.com/panahi-projects/flowminate/issues/7)، [۸](https://github.com/panahi-projects/flowminate/issues/8) |
| ۶ | طراحی، نظارت و نسخه‌بندی | مسئول پشتیبانی محل توقف اجرای واقعی را روی نسخهٔ درست پیدا کند و ناشر بتواند تغییرات نسخهٔ بعدی را بررسی کند. | [۳۳](https://github.com/panahi-projects/flowminate/issues/33)، [۳۵](https://github.com/panahi-projects/flowminate/issues/35)، [۳۶](https://github.com/panahi-projects/flowminate/issues/36)، [۴۱](https://github.com/panahi-projects/flowminate/issues/41)، [۴۲](https://github.com/panahi-projects/flowminate/issues/42)، [۴۳](https://github.com/panahi-projects/flowminate/issues/43) |
| ۷ | افزونه‌ها و رویدادها | یک توسعه‌دهندهٔ خارج از تیم، گره جدیدی را در برنامهٔ میزبان ثبت، شبیه‌سازی و اجرا کند. تکرار یک رویداد، اجرای دوم نسازد. | [۳۸](https://github.com/panahi-projects/flowminate/issues/38)، [۳۹](https://github.com/panahi-projects/flowminate/issues/39)، [۴۰](https://github.com/panahi-projects/flowminate/issues/40) |
| ۸ | سفارشی‌سازی و همکاری | دو مشتری از الگوی پایه استفاده کنند، تعارض ارتقا را ببینند و پیش‌نویس‌های مشترک یا تولیدشده را پیش از انتشار بازبینی کنند. | [۳۷](https://github.com/panahi-projects/flowminate/issues/37)، [۴۴](https://github.com/panahi-projects/flowminate/issues/44)، [۴۵](https://github.com/panahi-projects/flowminate/issues/45) |

در فاز هشتم، برای تبادل BPMN نیز باید زیرمجموعهٔ قابل پشتیبانی و فایل‌های نمونهٔ سازمان‌ها مشخص شوند. جزئیات این موضوع در [بخش سازگاری طرح اولیه](Flowminate-plan.fa.html#exchange) آمده است.

## فهرست قابلیت‌ها

شمارهٔ هر پیشنهاد در ستون اول ثابت است. ستون آخر به Issue شامل شرح انگلیسی و سه معیار پذیرش پیوند دارد.

### موتور اجرای فرایندها

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-01"></a>۱ | **شرط‌های ترکیبی** | سفارش با مبلغ بالا و مشتری جدید یا اعتبار ناکافی به مدیر ارجاع شود. | ضروری | ۱ | [#1](https://github.com/panahi-projects/flowminate/issues/1) |
| <a id="feature-02"></a>۲ | **نگاشت داده بین مراحل** | تعداد تأییدشدهٔ کارشناس و موجودی دریافتی از API تعیین کنند سفارش رزرو شود یا به تدارکات برود. | ضروری | ۱ | [#2](https://github.com/panahi-projects/flowminate/issues/2) |
| <a id="feature-03"></a>۳ | **اجرای موازی و ادغام مسیرها** | مالی و فروش هم‌زمان بررسی کنند. پس از تأیید هر دو، فقط یک فاکتور صادر شود. | ضروری | ۵ | [#3](https://github.com/panahi-projects/flowminate/issues/3) |
| <a id="feature-04"></a>۴ | **حلقه و پیمایش مجموعه‌ها** | برای هر ردیف سفارش موجودی بررسی و نتیجهٔ همان ردیف ثبت شود. | بالا | ۵ | [#4](https://github.com/panahi-projects/flowminate/issues/4) |
| <a id="feature-05"></a>۵ | **زیرفرایند نسخه‌دار** | فروش و تمدید قرارداد از یک فرایند مشترک اعتبارسنجی مشتری استفاده کنند. | بالا | ۵ | [#5](https://github.com/panahi-projects/flowminate/issues/5) |
| <a id="feature-06"></a>۶ | **انتظار و تأخیر** | فرایند تا تاریخ تحویل، پایان یک بازه یا دریافت پاسخ پرداخت متوقف بماند. | بالا | ۵ | [#6](https://github.com/panahi-projects/flowminate/issues/6) |
| <a id="feature-07"></a>۷ | **تلاش مجدد و بازیابی عملیات** | هنگام قطع سرویس پرداخت، وضعیت تراکنش بررسی و فقط عملیات قابل تکرار دوباره اجرا شود. | ضروری | ۵ | [#7](https://github.com/panahi-projects/flowminate/issues/7) |
| <a id="feature-08"></a>۸ | **عملیات جبرانی** | اگر صدور فاکتور شکست خورد، رزرو قبلی انبار آزاد شود. | بالا | ۵ | [#8](https://github.com/panahi-projects/flowminate/issues/8) |

### مدیریت داده‌های پویا

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-09"></a>۹ | **طراحی موجودیت‌ها** | مدیر سازمان نوع دادهٔ مشتری، سفارش یا قرارداد را یک بار تعریف و در چند فرایند استفاده کند. | ضروری | ۲ | [#9](https://github.com/panahi-projects/flowminate/issues/9) |
| <a id="feature-10"></a>۱۰ | **تولید خودکار CRUD** | برای هر موجودیت، فرم ثبت و ویرایش، جدول، API، جست‌وجو، فیلتر، مرتب‌سازی و بازیابی تولید شود. | ضروری | ۲ | [#10](https://github.com/panahi-projects/flowminate/issues/10) |
| <a id="feature-11"></a>۱۱ | **طراحی روابط بین موجودیت‌ها** | یک مشتری چند سفارش داشته باشد و هر سفارش چند محصول را از طریق اقلام سفارش به هم مرتبط کند. | ضروری | ۲ | [#11](https://github.com/panahi-projects/flowminate/issues/11) |
| <a id="feature-12"></a>۱۲ | **فیلدهای محاسباتی** | مجموع ردیف‌ها، تخفیف و مالیات با قواعد گرد کردن یکسان محاسبه شوند. | بالا | ۲ | [#12](https://github.com/panahi-projects/flowminate/issues/12) |
| <a id="feature-13"></a>۱۳ | **اتصال به داده‌های میزبان** | برای استعلام یا رزرو کالا، از سامانهٔ انبار فعلی سازمان استفاده شود. | ضروری | ۲ | [#13](https://github.com/panahi-projects/flowminate/issues/13) |
| <a id="feature-14"></a>۱۴ | **نسخه‌بندی مدل داده** | پیش از تغییر نوع یا حذف یک فیلد، فرم‌ها و اجراهای وابسته به آن مشخص شوند. | بالا | ۲ | [#14](https://github.com/panahi-projects/flowminate/issues/14) |

### فرم‌ساز

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-15"></a>۱۵ | **فیلدهای شرطی** | انتخاب نوع «شخص حقوقی» فیلد شناسهٔ ملی را نمایش دهد و اجباری کند. | ضروری | ۱ | [#15](https://github.com/panahi-projects/flowminate/issues/15) |
| <a id="feature-16"></a>۱۶ | **ردیف‌های تکرارشونده در فرم** | کاربر چند کالا با تعداد و مبلغ مستقل به یک سفارش اضافه کند. | ضروری | ۲ | [#16](https://github.com/panahi-projects/flowminate/issues/16) |
| <a id="feature-17"></a>۱۷ | **گزینه‌های پویا و جست‌وجوی رکورد** | با انتخاب شهر، فهرست شعب مجاز همان شهر از API یا موجودیت شعبه دریافت شود. | ضروری | ۲ | [#17](https://github.com/panahi-projects/flowminate/issues/17) |
| <a id="feature-18"></a>۱۸ | **فرم‌ها و بخش‌های مشترک** | بلوک نشانی در فرم‌های فروش و خدمات استفاده شود و ارتقای آن قابل کنترل باشد. | بالا | ۲ | [#18](https://github.com/panahi-projects/flowminate/issues/18) |
| <a id="feature-19"></a>۱۹ | **دسترسی در سطح فیلد** | قیمت خرید برای فروشنده مخفی باشد، مدیر آن را ببیند و فقط مالی بتواند آن را تغییر دهد. | ضروری | ۳ | [#19](https://github.com/panahi-projects/flowminate/issues/19) |
| <a id="feature-20"></a>۲۰ | **فیلدهای تخصصی** | در فرم تحویل کالا تاریخ شمسی یا میلادی، مبلغ، فایل، امضا، موقعیت مکانی و بارکد ثبت شود. | بالا | ۲ | [#20](https://github.com/panahi-projects/flowminate/issues/20) |

### مدیریت وظایف و ساختار سازمانی

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-21"></a>۲۱ | **واگذاری پویای وظایف** | درخواست به مدیر مستقیم ثبت‌کننده یا یکی از اعضای تیم مالی سپرده شود. | ضروری | ۳ | [#21](https://github.com/panahi-projects/flowminate/issues/21) |
| <a id="feature-22"></a>۲۲ | **کارتابل مستقل و قابل جاسازی** | کارمند از داخل CRM قدیمی‌ترین درخواست باز خود را پیدا و تکمیل کند، حتی اگر هزاران اجرای جدیدتر ثبت شده باشد. | ضروری | ۳ | [#22](https://github.com/panahi-projects/flowminate/issues/22) |
| <a id="feature-23"></a>۲۳ | **مهلت و تقویم کاری** | مهلت بررسی خرید بر اساس ساعت کاری، تعطیلات و منطقهٔ زمانی سازمان محاسبه شود. | بالا | ۳ | [#23](https://github.com/panahi-projects/flowminate/issues/23) |
| <a id="feature-24"></a>۲۴ | **ارجاع خودکار پس از تأخیر** | پس از ۸ ساعت کاری یادآوری و پس از ۱۶ ساعت ارجاع به سرپرست انجام شود. | بالا | ۳ | [#24](https://github.com/panahi-projects/flowminate/issues/24) |
| <a id="feature-25"></a>۲۵ | **جانشینی موقت** | در بازهٔ مرخصی مدیر، وظایف مجاز او به جانشین منتقل و در پایان بازه تعیین تکلیف شوند. | بالا | ۳ | [#25](https://github.com/panahi-projects/flowminate/issues/25) |
| <a id="feature-26"></a>۲۶ | **تأیید چندمرحله‌ای و رأی‌گیری** | سقف خرید تعیین کند تأیید سرپرست، مالی، مدیرعامل یا رأی اکثریت لازم است. | ضروری | ۳ | [#26](https://github.com/panahi-projects/flowminate/issues/26) |

### شبیه‌سازی و آزمون فرایندها

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-27"></a>۲۷ | **ذخیرهٔ شبیه‌سازی به‌عنوان تست** | سناریوی «امتیاز ۶۹ به پیگیری می‌رود» ذخیره و با هر پیش‌نویس دوباره بررسی شود. | ضروری | ۴ | [#27](https://github.com/panahi-projects/flowminate/issues/27) |
| <a id="feature-28"></a>۲۸ | **تعریف پاسخ‌های آزمایشی API** | برای انبار سه پاسخ موجود، ناموجود و پایان مهلت تعریف شود و مراحل بعد نتیجه را مصرف کنند. | ضروری | ۴ | [#28](https://github.com/panahi-projects/flowminate/issues/28) |
| <a id="feature-29"></a>۲۹ | **اشکال‌زدایی گام‌به‌گام** | طراح پیش از شرط تخفیف توقف کند، مقدار ورودی را تغییر دهد و مسیر تازه را ببیند. | بالا | ۴ | [#29](https://github.com/panahi-projects/flowminate/issues/29) |
| <a id="feature-30"></a>۳۰ | **گزارش پوشش مسیرها** | روی بوم معلوم باشد کدام اتصال با دادهٔ معتبر طی شده، کدام اجباری نمایش داده شده و کدام هنوز تست نشده است. | بالا | ۴ | [#30](https://github.com/panahi-projects/flowminate/issues/30) |
| <a id="feature-31"></a>۳۱ | **شبیه‌سازی از دید نقش‌ها** | طراح فرم یک سفارش را از دید فروشنده، مدیر و مشتری مشاهده و تفاوت دسترسی‌ها را بررسی کند. | بالا | ۴ | [#31](https://github.com/panahi-projects/flowminate/issues/31) |
| <a id="feature-32"></a>۳۲ | **بازپخش اجرای واقعی** | پشتیبانی اجرای ناموفق یک سفارش را با حذف داده‌های حساس به سناریوی قابل تکرار تبدیل کند. | بالا | ۴ | [#32](https://github.com/panahi-projects/flowminate/issues/32) |

### تجربهٔ کاربری طراح

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-33"></a>۳۳ | **گروه‌بندی گره‌ها** | مراحل مالی در یک قاب نام‌دار قرار گیرند و بدون گم شدن اتصال‌های بیرونی جمع شوند. | بالا | ۶ | [#33](https://github.com/panahi-projects/flowminate/issues/33) |
| <a id="feature-34"></a>۳۴ | **نمایش منشأ و مصرف داده روی بوم** | با انتخاب شناسهٔ مشتری، تولیدکننده و مصرف‌کننده‌های آن روشن و مسیر فاقد مقدار مشخص شود. | ضروری | ۱ | [#34](https://github.com/panahi-projects/flowminate/issues/34) |
| <a id="feature-35"></a>۳۵ | **مسیریابی اتصال‌ها** | خط از روی گره‌ها عبور نکند و کاربر بتواند محل شکست خطوط را جابه‌جا کند. | بالا | ۶ | [#35](https://github.com/panahi-projects/flowminate/issues/35) |
| <a id="feature-36"></a>۳۶ | **پالت فرمان‌ها** | با Ctrl+K یا Cmd+K گرهی پیدا، انتخاب یا اضافه شود و فرمان‌های مجاز در دسترس باشند. | متوسط | ۶ | [#36](https://github.com/panahi-projects/flowminate/issues/36) |
| <a id="feature-37"></a>۳۷ | **ویرایش گروهی و نظرگذاری** | دو طراح تغییرات یکدیگر را ببینند و روی یک گره کامنت بگذارند یا همکاری را خطاب قرار دهند. | متوسط | ۸ | [#37](https://github.com/panahi-projects/flowminate/issues/37) |

### اتصال به سرویس‌ها و توسعه‌پذیری

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-38"></a>۳۸ | **کیت توسعهٔ افزونه‌ها** | توسعه‌دهنده یک گره پرداخت را همراه با ظاهر، تنظیمات، اجرا، ترجمه و پاسخ آزمایشی در یک پکیج مستقل ارائه کند. | ضروری | ۷ | [#38](https://github.com/panahi-projects/flowminate/issues/38) |
| <a id="feature-39"></a>۳۹ | **شروع با رویداد و زمان‌بندی** | ثبت فرم وب، تغییر وضعیت سفارش، وب‌هوک یا زمان‌بندی مشخص یک اجرا بسازد. | ضروری | ۷ | [#39](https://github.com/panahi-projects/flowminate/issues/39) |
| <a id="feature-40"></a>۴۰ | **کتابخانهٔ اتصال‌های آماده** | میزبان اتصال‌های ایمیل، پیامک، تلگرام، بله و ذخیره‌سازی را بر اساس نیاز فعال کند. | بالا | ۷ | [#40](https://github.com/panahi-projects/flowminate/issues/40) |

### مدیریت نسخه، گزارش‌گیری و نظارت

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-41"></a>۴۱ | **مقایسه و بازگردانی نسخه‌ها** | ناشر تغییرات شرط‌ها، فرم‌ها و گره‌ها را ببیند و نسخهٔ قبلی را برای درخواست‌های جدید فعال کند. | ضروری | ۶ | [#41](https://github.com/panahi-projects/flowminate/issues/41) |
| <a id="feature-42"></a>۴۲ | **نظارت زنده روی بوم** | پشتیبانی محل توقف سفارش، مسئول مرحله و نتیجهٔ آخرین تلاش را در مسیر واقعی ببیند. | ضروری | ۶ | [#42](https://github.com/panahi-projects/flowminate/issues/42) |
| <a id="feature-43"></a>۴۳ | **تحلیل عملکرد فرایند** | مدیر زمان انتظار تأییدها و نرخ خطای عملیات را روی نقشهٔ حرارتی گره‌ها مقایسه کند. | بالا | ۶ | [#43](https://github.com/panahi-projects/flowminate/issues/43) |

### سفارشی‌سازی و طراحی هوشمند

| ردیف | قابلیت | نمونهٔ کاربرد | اولویت | فاز | GitHub |
|---|---|---|---|---|---|
| <a id="feature-44"></a>۴۴ | **الگوهای پایه با تنظیمات اختصاصی مشتری** | فروش کالا، خدمات و اشتراک از یک الگوی مشترک استفاده کنند و هنگام ارتقا تنظیمات اختصاصی هر سازمان حفظ شود. | بالا | ۸ | [#44](https://github.com/panahi-projects/flowminate/issues/44) |
| <a id="feature-45"></a>۴۵ | **دستیار هوشمند طراحی فرایند** | کاربر درخواست مرخصی را به فارسی یا انگلیسی شرح دهد و یک پیش‌نویس قابل بررسی با فرم، شرط و تست دریافت کند. | متوسط | ۸ | [#45](https://github.com/panahi-projects/flowminate/issues/45) |

## نمونهٔ ارزیابی یک انتشار

فرض کنید سقف اعتبار از ۵٬۰۰۰ به ۷٬۰۰۰ تغییر کند. پیش از انتشار، یک مجموعهٔ ثابت از سناریوها روی نسخهٔ فعال و پیش‌نویس اجرا می‌شود. در این نمونه، قانون برای مبلغ بالاتر از سقف، تأیید مدیر را الزامی می‌کند.

| مبلغ سفارش | نسخهٔ فعال | پیش‌نویس | نتیجهٔ مقایسه |
|---|---|---|---|
| ۵٬۰۰۰ | تأیید خودکار | تأیید خودکار | یکسان |
| ۶٬۰۰۰ | بررسی مدیر | تأیید خودکار | مسیر تغییر کرده و بررسی ناشر لازم است |
| ۷٬۰۰۰ | بررسی مدیر | تأیید خودکار | رفتار روی مرز جدید تغییر کرده است |
| ۷٬۰۰۱ | بررسی مدیر | بررسی مدیر | یکسان |

برای این ارزیابی، سناریوها با [۲۷](https://github.com/panahi-projects/flowminate/issues/27) ذخیره می‌شوند، پوشش معتبر با [۳۰](https://github.com/panahi-projects/flowminate/issues/30) بررسی می‌شود و ناشر در [۴۱](https://github.com/panahi-projects/flowminate/issues/41) محل تغییر را روی بوم می‌بیند.
