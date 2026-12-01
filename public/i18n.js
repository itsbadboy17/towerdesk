/* TowerDesk Arabic interface text. Loaded only when Arabic is selected.
   Pages are written in English; this swaps known phrases in place (text, placeholders, labels)
   and keeps watching, so text drawn later by the live pages is translated too. Anything not in
   the dictionary — device names, usernames, numbers, technical terms such as CCQ, SNR, MAC, IP,
   PPPoE and SAS — is left exactly as it is. Switching back to English restores the original. */
(function () {
    'use strict';
    window.TowerDesk = window.TowerDesk || {};

    var AR = {
        // Sidebar and shell
        'Network': 'الشبكة', 'Customers': 'العملاء', 'Overview': 'نظرة عامة', 'Monitoring': 'المراقبة',
        'Topology': 'مخطط الشبكة', 'Alerts': 'التنبيهات', 'Add Device': 'إضافة جهاز', 'Settings': 'الإعدادات',
        'Sign Out': 'تسجيل الخروج', 'Admin User': 'المدير', 'Super Admin': 'مدير عام', 'Language': 'اللغة',
        'Tower Map': 'خريطة الأبراج', 'Remote Actions': 'إجراءات عن بُعد', 'Plans': 'الباقات', 'Vouchers': 'الكروت',
        'Billing': 'الفوترة', 'Invoices': 'الفواتير', 'Tickets': 'التذاكر',
        // Common words and statuses
        'Live': 'مباشر', 'Connecting…': 'جارٍ الاتصال…', 'Disconnected — retrying': 'انقطع الاتصال — إعادة المحاولة',
        'Loading…': 'جارٍ التحميل…', 'Refresh': 'تحديث', 'Cancel': 'إلغاء', 'Close': 'إغلاق', 'Yes': 'نعم', 'No': 'لا',
        'Status': 'الحالة', 'Signal': 'الإشارة', 'Traffic': 'حركة البيانات', 'Rate': 'السرعة', 'Noise': 'الضجيج',
        'Frequency': 'التردد', 'Channel': 'القناة', 'Tx power': 'قدرة الإرسال', 'Temp': 'الحرارة', 'Distance': 'المسافة',
        'Availability': 'التوفر', 'Latency': 'زمن الاستجابة', 'Avg latency': 'متوسط زمن الاستجابة', 'Uptime': 'نسبة التشغيل',
        'Up for': 'يعمل منذ', 'Down for': 'متوقف منذ', 'Unknown for': 'غير معروف منذ', 'Up': 'يعمل', 'Down': 'متوقف',
        'Unknown': 'غير معروف', 'Clients': 'العملاء', 'Capacity': 'السعة', 'Remote end': 'الطرف البعيد',
        '● Online': '● متصل', '● Offline': '● غير متصل', '● Monitored': '● مُراقَب', '● Connected': '● متصل',
        '● Reachable': '● يستجيب', '● Unreachable': '● لا يمكن الوصول', '● Checking…': '● جارٍ الفحص…',
        '● Login failed': '● فشل الدخول', '● Came online': '● عاد للعمل', '● Went offline': '● توقف',
        'Online': 'متصل', 'Offline': 'غير متصل', 'online': 'متصل', 'None found': 'لا يوجد', 'No devices yet': 'لا توجد أجهزة بعد', 'All': 'الكل', 'connected': 'متصل', 'link down': 'الرابط متوقف',
        'checking…': 'جارٍ الفحص…', 'unreachable': 'لا يمكن الوصول', 'total traffic': 'إجمالي حركة البيانات',
        'Open details': 'عرض التفاصيل', 'Sector': 'قطاع', 'Device': 'جهاز', 'Model': 'الموديل', 'Type': 'النوع',
        'Role': 'الدور', 'Firmware': 'الإصدار', 'Connected via': 'طريقة الاتصال', 'Last result': 'آخر نتيجة',
        // Monitoring
        'Network Monitor': 'مراقبة الشبكة', 'Devices': 'الأجهزة', 'Monitored': 'تحت المراقبة', 'Total Traffic': 'إجمالي حركة البيانات',
        'RX + TX, live': 'استقبال + إرسال، مباشر', 'Sectors': 'القطاعات', 'Subscribers': 'المشتركون',
        'Connected clients': 'عملاء متصلون', 'PtMP access points': 'نقاط توزيع', 'Needs attention': 'يحتاج إلى انتباه',
        'Live Devices': 'الأجهزة الآن', 'Backhaul links': 'روابط الربط الرئيسية', 'Sectors & devices': 'القطاعات والأجهزة',
        'Recent Events': 'آخر الأحداث', 'Time': 'الوقت', 'Event': 'الحدث', 'All providers': 'كل المزوّدين',
        'Unassigned': 'غير محدد', 'Both ends monitored': 'الطرفان تحت المراقبة', 'Slave end only': 'طرف السليف فقط',
        'Device detail': 'تفاصيل الجهاز', 'Link detail': 'تفاصيل الرابط', 'Sector detail': 'تفاصيل القطاع',
        'Open device page ↗': 'فتح صفحة الجهاز ↗', 'Ping': 'Ping', 'Traceroute': 'تتبّع المسار',
        'Open this end': 'فتح هذا الطرف', 'Live': 'مباشر', 'Latency (10 min)': 'زمن الاستجابة (10 دقائق)',
        'Registration (connected stations)': 'التسجيل (الأجهزة المتصلة)', 'Station': 'الجهاز', 'MAC / IP': 'MAC / IP',
        'SAS user': 'مستخدم SAS', 'Rate tx/rx': 'السرعة إرسال/استقبال', '↓ To client': '↓ إلى العميل',
        '↑ From client': '↑ من العميل', 'Not in SAS': 'غير موجود في SAS', 'Export to Excel': 'تصدير إلى Excel',
        'No stations registered right now.': 'لا توجد أجهزة مسجّلة الآن.', 'Traffic sent': 'البيانات المُرسلة',
        '○ Not monitored — read from the slave': '○ غير مُراقَب — القراءة من السليف',
        'Nothing needs attention — every reachable device, link and customer radio looks fine.': 'لا شيء يحتاج إلى انتباه — كل الأجهزة والروابط وأجهزة العملاء التي يمكن الوصول إليها تعمل جيداً.',
        'No events yet. Status changes will appear here.': 'لا توجد أحداث بعد. ستظهر تغيّرات الحالة هنا.',
        "Can't reach the tower network": 'تعذّر الوصول إلى شبكة البرج',
        // Overview
        'Devices online': 'الأجهزة المتصلة', 'Uplinks': 'روابط المصدر', 'Customer radios': 'أجهزة العملاء',
        'Registered on sectors': 'مسجّلة على القطاعات', 'Subscribers online': 'المشتركون المتصلون', 'From SAS': 'من SAS',
        'SAS not connected': 'SAS غير مربوط', 'Total traffic': 'إجمالي حركة البيانات', 'Link': 'الرابط',
        'Capacity used': 'السعة المستخدمة', 'Radios': 'الأجهزة', 'Weakest radio': 'أضعف جهاز',
        'Top users right now': 'الأكثر استخداماً الآن', 'Recent changes': 'آخر التغيّرات',
        'Since TowerDesk was opened': 'منذ فتح TowerDesk', 'Open Monitoring': 'فتح المراقبة', 'Open Topology': 'فتح مخطط الشبكة',
        'Open SAS': 'فتح SAS', 'No status changes yet.': 'لا توجد تغيّرات في الحالة بعد.', 'By live download': 'حسب التنزيل الآن',
        'No backhaul links found yet.': 'لم يُعثر على روابط رئيسية بعد.', 'No sectors found yet.': 'لم يُعثر على قطاعات بعد.',
        'came online': 'عاد للعمل', 'went offline': 'توقف',
        // Topology
        'Network tree': 'شجرة الشبكة', 'Tower': 'البرج', 'Routers and other devices': 'الراوترات والأجهزة الأخرى',
        'Uplinks, devices, sectors and customer radios': 'روابط المصدر والأجهزة والقطاعات وأجهزة العملاء',
        // SAS
        'Connect server': 'ربط السيرفر', 'Online Now': 'متصلون الآن', 'Active sessions': 'جلسات نشطة',
        'Known accounts': 'حسابات معروفة', 'Download': 'التنزيل', 'Upload': 'الرفع', 'Aggregate, live': 'الإجمالي، مباشر',
        'Subscriber Sessions': 'جلسات المشتركين', 'Subscriber': 'المشترك', 'Plan': 'الباقة', 'Sector / radio': 'القطاع / الجهاز',
        'Session': 'الجلسة', 'Data (↓ / ↑)': 'البيانات (↓ / ↑)', 'Live rate': 'السرعة الآن',
        'No subscribers match.': 'لا يوجد مشتركون مطابقون.', "Radios and users that don't match": 'أجهزة ومستخدمون غير متطابقين',
        'Username': 'اسم المستخدم', 'Password': 'كلمة المرور', 'Account': 'الحساب', 'IP address': 'عنوان IP',
        'MAC address': 'عنوان MAC', 'Downloaded': 'تم تنزيله', 'Uploaded': 'تم رفعه', 'Live speed': 'السرعة الآن',
        'Expires': 'ينتهي في', 'Phone': 'الهاتف', 'Last seen': 'آخر ظهور', 'On the tower': 'على البرج', 'Radio': 'الجهاز',
        'Open this sector': 'فتح هذا القطاع', 'Not connected right now.': 'غير متصل الآن.',
        'No radio on a monitored sector has this MAC address.': 'لا يوجد جهاز على قطاع مُراقَب بهذا العنوان.',
        'RADIUS / SAS server': 'سيرفر RADIUS / SAS', 'Source': 'المصدر', 'Not connected': 'غير مربوط',
        'Host / IP': 'العنوان / IP', 'Port': 'المنفذ', 'Save & use': 'حفظ واستخدام', 'Sector / NAS label': 'اسم القطاع / NAS',
        'Demo data.': 'بيانات تجريبية.', 'No RADIUS/SAS server connected.': 'لا يوجد سيرفر RADIUS/SAS مربوط.',
        // Settings
        'Software updates': 'تحديثات البرنامج', 'GitHub repository': 'مستودع GitHub', 'Stable releases': 'الإصدارات المستقرة',
        'Pre-releases (early)': 'إصدارات تجريبية (مبكرة)', 'Save source': 'حفظ المصدر', 'Check for updates': 'البحث عن تحديثات',
        'Access token (only for a private repository)': 'رمز الوصول (للمستودع الخاص فقط)', 'Remove saved token': 'حذف الرمز المحفوظ',
        'Backup and restore': 'النسخ الاحتياطي والاستعادة', 'Devices, saved logins and settings': 'الأجهزة وبيانات الدخول والإعدادات',
        'Download backup': 'تنزيل نسخة احتياطية', 'Restore from a backup file': 'الاستعادة من ملف نسخة احتياطية',
        'Restore…': 'استعادة…', 'About this install': 'عن هذه النسخة', 'Portable & offline': 'محمولة وتعمل بدون إنترنت',
        'Version': 'الإصدار', 'Self-update': 'التحديث الذاتي', 'Data': 'البيانات', 'Internet': 'الإنترنت',
        'Local only': 'محلية فقط', 'Not required': 'غير مطلوب', 'Supported': 'مدعوم', 'Offline-ready': 'يعمل بدون إنترنت',
        'You are up to date.': 'لديك أحدث إصدار.', 'Download & install': 'تنزيل وتثبيت', 'Release notes': 'ملاحظات الإصدار',
        // Alerts / Add device (common labels)
        'Acknowledge': 'تأكيد الاستلام', 'Active': 'نشط', 'Resolved': 'تم الحل', 'Severity': 'الأهمية', 'Message': 'الرسالة',
        'Critical': 'حرِج', 'Warning': 'تحذير', 'Opened': 'بدأ في', 'Name': 'الاسم', 'IP Address': 'عنوان IP',
        'Location': 'الموقع', 'Method': 'الطريقة', 'Upstream provider': 'المزوّد', 'Save & test': 'حفظ واختبار',
        'Tower details': 'تفاصيل البرج', 'Search': 'بحث', 'Actions': 'الإجراءات', 'Remove': 'حذف', 'Edit': 'تعديل',
        'Saved Logins': 'بيانات الدخول المحفوظة', 'Scan': 'فحص', 'Test': 'اختبار', 'Add': 'إضافة', 'Save': 'حفظ'
    };

    // Phrases with a number or name in the middle.
    // Added after going through every page in Arabic and collecting what was still English.
    var AR_MORE = {
        "OLT detail": "تفاصيل OLT",
        "ONUs (fibre customers)": "أجهزة ONU (مشتركو الألياف)",
        "ONUs online": "ONU متصلة",
        "Rx power": "قدرة الاستقبال",
        "Tx power": "قدرة الإرسال",
        "Rx at OLT": "الاستقبال عند OLT",
        "Temp": "الحرارة",
        "Temperature": "درجة الحرارة",
        "Distance": "المسافة",
        "Fibre length": "طول الليف",
        "Serial / MAC": "الرقم التسلسلي / MAC",
        "Search ONUs": "بحث في أجهزة ONU",
        "Search name, user, serial or MAC": "ابحث بالاسم أو المستخدم أو الرقم التسلسلي أو MAC",
        "No ONU matches.": "لا يوجد ONU مطابق.",
        "No ONUs registered on this OLT right now.": "لا توجد أجهزة ONU مسجلة على هذا OLT حالياً.",
        "Not in SAS": "غير موجود في SAS",
        "matched by name": "مطابقة بالاسم",
        "session offline": "الجلسة غير متصلة",
        "Connect your SAS server on the SAS page to see the PPPoE user of each ONU.": "اربط سيرفر SAS من صفحة SAS لرؤية مستخدم PPPoE لكل ONU.",
        "OLT (Fiber, reads its ONUs over SNMP)": "OLT (ألياف، يقرأ أجهزة ONU عبر SNMP)",
        "ONU (Fiber GPON/EPON)": "ONU (ألياف GPON/EPON)",
        "Show the optical power history of this ONU": "عرض سجل القدرة الضوئية لهذا ONU",
        "Show this radio's signal history": "عرض سجل إشارة هذا الراديو",
        "weak optical power or running hot": "قدرة ضوئية ضعيفة أو حرارة مرتفعة",
        "Backhaul link": "رابط رئيسي",
        "Sector (PtMP)": "قطاع (PtMP)",
        "Device": "جهاز",
        "Other": "أخرى",
        "Interface": "المنفذ",
        "Clients total": "مجموع العملاء",
        "Traffic & interfaces": "الحركة والمنافذ",
        "Traffic & clients": "الحركة والعملاء",
        "Traffic": "الحركة",
        "MAC / IP": "MAC / IP",
        "signal": "الإشارة",
        "CPU": "المعالج",
        "RAM": "الذاكرة",
        "Down": "تنزيل",
        "Up": "رفع",
        "Link": "الرابط",
        "Tower network unreachable — status unknown": "شبكة البرج غير قابلة للوصول — الحالة غير معروفة",
        "Nothing on it answered — if you connect through a VPN, check that it is open.": "لم يرد أي جهاز عليها — إذا كنت تتصل عبر VPN فتأكد أنه مفتوح.",
        "Read-only connection": "اتصال للقراءة فقط",
        "Last Result": "آخر نتيجة",
        "Now": "الآن",
        "Towers": "الأبراج",
        "Logged in and collecting live data.": "تم تسجيل الدخول وجاري جمع البيانات المباشرة.",
        "No reply to ping or the management port.": "لا يوجد رد على ping أو منفذ الإدارة.",
        "Answers ping/web, but with no login — status only, no traffic graphs. Add a login or SNMP to monitor it fully.": "يرد على ping/الويب لكن بدون تسجيل دخول — الحالة فقط بدون رسوم الحركة. أضف تسجيل دخول أو SNMP لمراقبته بالكامل.",
        "Switch to light theme": "التبديل إلى المظهر الفاتح",
        "Switch to dark theme": "التبديل إلى المظهر الداكن",
        "Open navigation menu": "فتح قائمة التنقل",
        "open Monitoring": "افتح المراقبة",
        "Live monitor": "المراقبة المباشرة",
        "All clear": "كل شيء سليم",
        "Active Alerts": "التنبيهات النشطة",
        "Resolved alerts": "التنبيهات المحلولة",
        "Resolved (24h)": "تم حلها (24 ساعة)",
        "Events": "الأحداث",
        "History": "السجل",
        "Problem": "المشكلة",
        "Resolution": "الحل",
        "Duration": "المدة",
        "Lasted": "استمر",
        "Action": "إجراء",
        "Check": "تحقق",
        "Device offline": "الجهاز غير متصل",
        "Device responded again": "عاد الجهاز للاستجابة",
        "Closed automatically": "أُغلق تلقائياً",
        "Devices going online / offline": "اتصال / انقطاع الأجهزة",
        "Latency ≥ 200 ms": "زمن الاستجابة ≥ 200 مللي ثانية",
        "Critical": "حرج",
        "Warning": "تحذير",
        "Notifications blocked in browser": "الإشعارات محظورة في المتصفح",
        "No active alerts. Devices that stop responding show up here within seconds.": "لا توجد تنبيهات نشطة. الأجهزة التي تتوقف عن الاستجابة تظهر هنا خلال ثوانٍ.",
        "From the live monitor · updates every 10 s": "من المراقبة المباشرة · تحديث كل 10 ث",
        "Register New Device": "تسجيل جهاز جديد",
        "Device Name": "اسم الجهاز",
        "Device Type": "نوع الجهاز",
        "Select type": "اختر النوع",
        "Connect Using": "الاتصال عبر",
        "Monitor via": "المراقبة عبر",
        "Connection Result": "نتيجة الاتصال",
        "Test Connection": "اختبار الاتصال",
        "Auto-detect": "كشف تلقائي",
        "Add Selected": "إضافة المحدد",
        "Save login": "حفظ الدخول",
        "Scan": "فحص",
        "Scan a Network": "فحص شبكة",
        "Scan progress": "تقدم الفحص",
        "Enable SNMP": "تفعيل SNMP",
        "Fix unconnected": "إصلاح غير المتصلة",
        "IP Range": "نطاق IP",
        "Found": "تم العثور",
        "Stop": "إيقاف",
        "Delete": "حذف",
        "My Devices": "أجهزتي",
        "Apply to selected": "تطبيق على المحدد",
        "Select all devices": "تحديد كل الأجهزة",
        "Select all found devices": "تحديد كل الأجهزة المكتشفة",
        "Label (optional)": "تسمية (اختياري)",
        "Community": "Community",
        "SNMP Community": "SNMP Community",
        "SNMP community": "SNMP community",
        "SNMP Community (optional)": "SNMP Community (اختياري)",
        "SNMP community (optional)": "SNMP community (اختياري)",
        "Username & password": "اسم المستخدم وكلمة المرور",
        "Ping only (no login)": "Ping فقط (بدون دخول)",
        "Web UI (HTTP)": "واجهة الويب (HTTP)",
        "Web UI (HTTPS)": "واجهة الويب (HTTPS)",
        "Mimosa login": "دخول Mimosa",
        "Ubiquiti airOS login": "دخول Ubiquiti airOS",
        "TP-Link router login": "دخول راوتر TP-Link",
        "MikroTik Router": "راوتر MikroTik",
        "Cisco Router": "راوتر Cisco",
        "TP-Link Router": "راوتر TP-Link",
        "Checks the device is up. No login needed. Good for ONUs and anything you only want to watch.": "يتحقق أن الجهاز يعمل. لا يحتاج تسجيل دخول. مناسب لأجهزة ONU وأي جهاز تريد مراقبته فقط.",
        "Finds every device in a range · read-only, never logs in": "يجد كل الأجهزة في النطاق · قراءة فقط ولا يسجل الدخول أبداً",
        "Tried automatically when you add a device": "تُجرَّب تلقائياً عند إضافة جهاز",
        "Or type one login for all selected": "أو اكتب دخولاً واحداً لكل المحدد",
        "Enter an IP and press": "أدخل عنوان IP واضغط",
        "Try my": "جرّب",
        "login": "دخول",
        "leave blank to keep": "اتركه فارغاً للإبقاء",
        "to find the vendor and the best way to connect, or pick a method and press": "لمعرفة الشركة وأفضل طريقة للاتصال، أو اختر طريقة واضغط",
        "Whatever matches is saved encrypted with each device. Leave both empty to add with status checks only and set logins later.": "ما يتطابق يُحفظ مشفراً مع كل جهاز. اترك الحقلين فارغين للإضافة بفحص الحالة فقط وأضف الدخول لاحقاً.",
        "Try your saved logins & SNMP communities on every device that isn't connected yet": "جرّب بيانات الدخول و SNMP المحفوظة على كل جهاز لم يتصل بعد",
        "Turn on SNMP on the router and monitor it that way": "شغّل SNMP على الراوتر وراقبه بهذه الطريقة",
        "Timed out (device unreachable or port filtered)": "انتهت المهلة (الجهاز غير قابل للوصول أو المنفذ محجوب)",
        "Wrong username or password": "اسم المستخدم أو كلمة المرور خطأ",
        "e.g. Building A, Roof": "مثال: المبنى أ، السطح",
        "e.g. Core NAS": "مثال: NAS الرئيسي",
        "e.g. Main admin": "مثال: المدير الرئيسي",
        "e.g. Tower North Router": "مثال: راوتر البرج الشمالي",
        "Demo data (sample subscribers)": "بيانات تجريبية (مشتركون للعرض)",
        "FreeRADIUS (SQL)": "FreeRADIUS (SQL)",
        "MikroTik NAS (PPPoE / Hotspot)": "MikroTik NAS (PPPoE / Hotspot)",
        "SAS Radius 4 (manager login)": "SAS Radius 4 (دخول المدير)",
        "Where TowerDesk reads your subscribers from": "من أين يقرأ TowerDesk مشتركيك",
        "Filter subscribers": "تصفية المشتركين",
        "Search subscribers": "بحث في المشتركين",
        "Search name, username, IP, MAC or sector…": "ابحث بالاسم أو المستخدم أو IP أو MAC أو القطاع…",
        "These are sample subscriber sessions — connect your RADIUS/SAS server to see real customers.": "هذه جلسات مشتركين للعرض — اربط سيرفر RADIUS/SAS لرؤية العملاء الحقيقيين.",
        "A backup is one file with your devices, saved logins, alerts and settings.": "النسخة الاحتياطية ملف واحد فيه أجهزتك وبيانات الدخول المحفوظة والتنبيهات والإعدادات.",
        "Keep it private:": "احتفظ به بشكل خاص:",
        "it holds your saved device passwords together with the key that unlocks them. Monitoring history is not included.": "يحتوي كلمات مرور أجهزتك المحفوظة مع المفتاح الذي يفتحها. سجل المراقبة غير مشمول.",
        "TowerDesk can update itself from your GitHub repository. Nothing is downloaded until you check — the app stays fully offline otherwise.": "يستطيع TowerDesk تحديث نفسه من مستودع GitHub. لا يُنزَّل شيء حتى تضغط تحقق — وغير ذلك يبقى التطبيق بلا إنترنت تماماً.",
        "…or a release manifest URL (optional)": "…أو رابط ملف الإصدار (اختياري)",
        "Read-only GitHub token": "رمز GitHub للقراءة فقط",
        "Upgrade Premium": "ترقية",
        "Upgrade Infrastructure": "ترقية البنية",
        "Unlock unlimited towers, real-time sync & advanced analytics.": "أبراج غير محدودة ومزامنة فورية وتحليلات متقدمة."
    };
    Object.keys(AR_MORE).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) AR[k] = AR_MORE[k]; });

    // Sector advisor and AI settings.
    var AR_ADVISOR = {
        "Real data": "البيانات الحقيقية",
        "Demo data": "بيانات تجريبية",
        "Lab data": "بيانات المختبر",
        "Your real towers and devices.": "أبراجك وأجهزتك الحقيقية.",
        "A sample tower for trying the screens. Changes nothing.": "برج تجريبي لتجربة الشاشات. لا يغيّر أي شيء.",
        "Your test lab (for example GNS3): its own devices and data, never your real ones.": "مختبر الاختبار (مثل GNS3): أجهزته وبياناته الخاصة، وليست الحقيقية أبداً.",
        "Lab data: your test lab, with its own devices and data. Nothing here touches your real towers.": "بيانات المختبر: مختبر الاختبار بأجهزته وبياناته الخاصة. لا شيء هنا يمس أبراجك الحقيقية.",
        "Starting the lab…": "جارٍ تشغيل المختبر…",
        "The lab did not start. Check its folder and port in Settings.": "لم يبدأ المختبر. تحقق من مجلده ومنفذه في الإعدادات.",
        "A test lab, separate from your real data": "مختبر اختبار منفصل عن بياناتك الحقيقية",
        "Lab data folder": "مجلد بيانات المختبر",
        "Lab port": "منفذ المختبر",
        "Also start the pretend SAS server (invented subscribers for the lab)": "شغّل أيضاً خادم SAS التجريبي (مشتركون وهميون للمختبر)",
        "Start the lab": "شغّل المختبر",
        "Stop the lab": "أوقف المختبر",
        "Choose Lab data in the top bar to open a second TowerDesk with its own devices and its own data folder, for testing against a lab network (for example GNS3). It listens on this computer only and can never use your real data folder.": "اختر بيانات المختبر في الشريط العلوي لفتح نسخة ثانية من TowerDesk بأجهزتها ومجلد بياناتها الخاص، للاختبار على شبكة مختبر (مثل GNS3). تعمل على هذا الحاسوب فقط ولا يمكنها استخدام مجلد بياناتك الحقيقي.",
        "The lab is running.": "المختبر يعمل.",
        "The lab is stopped.": "المختبر متوقف.",
        "You are in the lab now.": "أنت في المختبر الآن.",
        "192.168.1.0/24 or 10.0.0.1-50": "192.168.1.0/24 أو 10.0.0.1-50",
        "Unreachable": "غير قابل للوصول",
        "Checking…": "جارٍ الفحص…",
        "View": "العرض",
        "On a sector's card, the advisor can ask Claude to explain what is wrong and propose setting changes. It runs only when you press the button, and each run is billed to this key. Customer names, usernames, MAC and IP addresses are not sent: clients go as \"client 1\", \"client 2\". With no key saved, it uses Claude Code on this PC instead, if that is signed in. Without either, the built-in checks still work, fully offline.": "في بطاقة القطاع يمكن للمستشار أن يطلب من Claude شرح المشكلة واقتراح تغييرات الإعدادات. يعمل فقط عند الضغط على الزر، وتُحاسَب كل مرة على هذا المفتاح. لا تُرسل أسماء المشتركين ولا أسماء المستخدمين ولا عناوين MAC أو IP: يُرسَل المشتركون باسم \"مشترك 1\" و\"مشترك 2\". إن لم يُحفظ مفتاح فيستخدم Claude Code على هذا الحاسوب إن كان مسجّلاً الدخول. وبدون أيٍّ منهما تبقى الفحوص المدمجة تعمل دون إنترنت.",
        "Paste your key": "الصق مفتاحك",
        "Read-only GitHub token": "رمز GitHub للقراءة فقط",
        "Telegram alerts · WhatsApp notices · needs internet": "تنبيهات Telegram · إشعارات واتساب · يحتاج إنترنت",
        "TowerDesk can post new outages and recoveries to a Telegram chat. This is the only part of TowerDesk that needs the internet, and only when you switch it on. Each message says which customers are affected. WhatsApp is not sent automatically: use": "يستطيع TowerDesk نشر الأعطال الجديدة وعودة الخدمة في محادثة Telegram. هذا هو الجزء الوحيد الذي يحتاج إنترنت، وفقط عند تشغيله. تذكر كل رسالة المشتركين المتأثرين. واتساب لا يُرسل تلقائياً: استخدم",
        "in a device card, which opens your own WhatsApp.": "في بطاقة الجهاز، فيفتح واتساب الخاص بك.",
        "How do I set up the Telegram bot?": "كيف أُعدّ بوت Telegram؟",
        "In Telegram, open": "في Telegram افتح",
        "send": "أرسل",
        "and copy the token it gives you.": "وانسخ الرمز الذي يعطيك إياه.",
        "Open your new bot and press": "افتح البوت الجديد واضغط",
        "Start": "ابدأ",
        "(or add it to a group).": "(أو أضفه إلى مجموعة).",
        "Send any message to": "أرسل أي رسالة إلى",
        "to see your chat id (a group id starts with a minus sign).": "لترى معرّف محادثتك (معرّف المجموعة يبدأ بعلامة ناقص).",
        "Paste both below, save, then press": "الصق الاثنين أدناه ثم احفظ ثم اضغط",
        "Send a test message": "أرسل رسالة اختبار",
        "Bot token": "رمز البوت",
        "Chat id": "معرّف المحادثة",
        "A device stops answering": "جهاز يتوقف عن الرد",
        "A device comes back": "جهاز يعود للعمل",
        "Slow connection (can be noisy)": "اتصال بطيء (قد يكثر التنبيه)",
        "Phone country code for WhatsApp": "رمز الدولة للهاتف في واتساب",
        "964 for Iraq. Turns 0770… into 964770…": "964 للعراق. يحوّل 0770… إلى 964770…",
        "Send Telegram messages": "أرسل رسائل Telegram",
        "Who can sign in, and what they may do": "من يمكنه الدخول وما يحق له فعله",
        "The login is off.": "تسجيل الدخول متوقف.",
        "Anyone who can open this page can change everything. Create the first account (it becomes the admin) to turn the login on. You will be signed in right away.": "أي شخص يستطيع فتح هذه الصفحة يمكنه تغيير كل شيء. أنشئ الحساب الأول (يصبح المدير) لتشغيل تسجيل الدخول. سيتم إدخالك فوراً.",
        "Everything: staff, settings, saved logins, backups, updates and money.": "كل شيء: الموظفون والإعدادات وبيانات الدخول المحفوظة والنسخ الاحتياطية والتحديثات والمال.",
        "Devices, monitoring, the advisor and neighbours. No staff, settings or money.": "الأجهزة والمراقبة والمستشار والأجهزة المجاورة. دون الموظفين أو الإعدادات أو المال.",
        "Look only, plus ping and traceroute. Cannot change anything.": "للاطلاع فقط، مع ping وتتبع المسار. لا يستطيع تغيير أي شيء.",
        "Add an account": "أضف حساباً",
        "Password (8 or more characters)": "كلمة المرور (8 أحرف أو أكثر)",
        "Create the admin account": "أنشئ حساب المدير",
        "Saved on this computer": "يُحفظ على هذا الحاسوب",
        "Demo numbers": "أرقام تجريبية",
        "Demo numbers: changes are not saved": "أرقام تجريبية: لا تُحفظ التغييرات",
        "These are": "هذه",
        "estimates": "تقديرات",
        "the plan prices you enter × the subscribers that are active in SAS. SAS does not report what was actually paid.": "أسعار الباقات التي تدخلها × المشتركون الفعّالون في SAS. لا يعرض SAS ما دُفع فعلاً.",
        "Active subscribers × plan price": "المشتركون الفعّالون × سعر الباقة",
        "No costs entered yet": "لم تُدخل تكاليف بعد",
        "Revenue minus costs": "الإيراد ناقص التكاليف",
        "Subscriptions ending in the next 5 weeks": "اشتراكات تنتهي خلال الأسابيع الخمسة القادمة",
        "This week": "هذا الأسبوع",
        "Next week": "الأسبوع القادم",
        "In 2 weeks": "بعد أسبوعين",
        "In 3 weeks": "بعد 3 أسابيع",
        "In 4 weeks": "بعد 4 أسابيع",
        "Customers whose subscription ends in each week, and what they pay. Subscriptions with no end date in SAS are not counted here.": "المشتركون الذين ينتهي اشتراكهم في كل أسبوع وما يدفعونه. الاشتراكات بلا تاريخ انتهاء في SAS لا تُحسب هنا.",
        "TowerDesk sends nothing. Each button opens": "لا يرسل TowerDesk شيئاً. كل زر يفتح",
        "your": "الخاص بك",
        "WhatsApp with the message ready, and you press Send there.": "والرسالة جاهزة، وأنت تضغط إرسال هناك.",
        "TowerDesk does not send these. Each button opens": "لا يرسل TowerDesk هذه الرسائل. كل زر يفتح",
        "WhatsApp reminder": "تذكير عبر واتساب",
        "One point a day, kept from the first day you open this page": "نقطة واحدة كل يوم، تُحفظ منذ أول يوم تفتح فيه هذه الصفحة",
        "Monthly revenue by day": "الإيراد الشهري حسب اليوم",
        "Currency": "العملة",
        "Monthly price of each plan": "السعر الشهري لكل باقة",
        "Price per month": "السعر في الشهر",
        "What is it, e.g. Bandwidth": "ما هي، مثل سعة الإنترنت",
        "Per month": "في الشهر",
        "Monthly costs": "التكاليف الشهرية",
        "A short summary of the network right now. You can change the text before you use it.": "ملخص قصير للشبكة الآن. يمكنك تعديل النص قبل استخدامه.",
        "Each box is a device. A line means “gets its internet from”: the box above feeds the box below. Click a box to change what it plugs into.": "كل مربع جهاز. الخط يعني «يحصل على الإنترنت من»: المربع الأعلى يغذي المربع الأسفل. اضغط على مربع لتغيير ما يتصل به.",
        "Network diagram": "مخطط الشبكة",
        "✓ What you set matches what its neighbours show.": "✓ ما حددته يطابق ما تُظهره الأجهزة المجاورة.",
        "not added": "غير مضاف",
        "Suggestion:": "اقتراح:",
        "it plugs into": "يتصل بـ",
        "No router or switch that TowerDesk can read is added yet. A MikroTik (API or SNMP) or a switch with SNMP can tell it who is next to it.": "لم يُضف بعد أي راوتر أو سويتش يستطيع TowerDesk قراءته. يمكن لـ MikroTik (API أو SNMP) أو سويتش يدعم SNMP أن يخبره بمن بجانبه.",
        "Not scanned yet. Press Scan neighbours: TowerDesk reads each router and switch’s neighbour table (read-only).": "لم يُفحص بعد. اضغط «افحص الأجهزة المجاورة»: يقرأ TowerDesk جدول الجيران في كل راوتر وسويتش (للقراءة فقط).",
        "No neighbours seen for this device yet. Only routers and switches that TowerDesk can log in to (MikroTik API or SNMP) report them.": "لم يُرَ أي جار لهذا الجهاز بعد. فقط الراوترات والسويتشات التي يستطيع TowerDesk الدخول إليها (MikroTik API أو SNMP) تُبلغ عنهم.",
        "Sends 4 small test packets and shows how many come back and how fast": "يرسل 4 حزم اختبار صغيرة ويعرض كم عاد منها وبأي سرعة",
        "Shows each router between this PC and the device": "يعرض كل راوتر بين هذا الحاسوب والجهاز",
        "Connection": "الاتصال",
        "Details": "التفاصيل",
        "Switch to Real data to change how a device is connected.": "انتقل إلى البيانات الحقيقية لتغيير طريقة اتصال الجهاز.",
        "Sector: point to multipoint, one radio serving many customers": "قطاع: نقطة إلى عدة نقاط، راديو واحد يخدم عدة مشتركين",
        "If this goes down:": "إن تعطّل هذا الجهاز:",
        "What happened": "ماذا حدث",
        "A fault": "عطل",
        "Planned maintenance": "صيانة مجدولة",
        "Message (you can change it)": "الرسالة (يمكنك تعديلها)",
        "Open WhatsApp and choose who": "افتح واتساب واختر المستلمين",
        "no phone number": "لا يوجد رقم هاتف",
        "No customers were matched to this device. SAS must be connected, and the sectors read.": "لم يُطابَق أي مشترك مع هذا الجهاز. يجب ربط SAS وقراءة القطاعات.",
        "Port": "المنفذ",
        "Link": "الرابط",
        "Speed": "السرعة",
        "In": "الوارد",
        "Out": "الصادر",
        "Up": "يعمل",
        "Nothing plugged in": "لا شيء موصول",
        "Switched off": "متوقف",
        "where it is, who installed it, what to know on a visit. Never passwords.": "أين هو، ومن ركّبه، وما يجب معرفته عند الزيارة. ليست كلمات مرور أبداً.",
        "No alerts and no messages for this device until then.": "لا تنبيهات ولا رسائل لهذا الجهاز حتى ذلك الحين.",
        "1 hour": "ساعة",
        "2 hours": "ساعتان",
        "4 hours": "4 ساعات",
        "8 hours": "8 ساعات",
        "1 day": "يوم",
        "No alerts or messages for these until they end": "لا تنبيهات ولا رسائل لهذه حتى تنتهي",
        "Main": "الرئيسية",
        "\"Devices behind it\" counts what the switch has learnt on that port (a sector counts all its customers). Errors that keep growing usually mean a bad cable or a speed mismatch.": "«أجهزة خلفه» هو عدد ما تعلّمه السويتش على ذلك المنفذ (القطاع يُحسب بكل مشتركيه). الأخطاء التي تتزايد باستمرار تعني غالباً كيبلاً سيئاً أو عدم توافق في السرعة.",
        "Cluster Status: Optimal": "حالة النظام: ممتازة",
        "Search (Ctrl+K)": "بحث (Ctrl+K)",
        "Try a different look (for testing)": "جرّب مظهراً آخر (للاختبار)",
        "Design A": "التصميم A",
        "Design B": "التصميم B",
        "Type the IP address. Press": "اكتب عنوان IP. اضغط",
        "if you like: TowerDesk looks at the device and works out what it is, and whether one of your saved logins opens it.": "إن أردت: ينظر TowerDesk إلى الجهاز ويحدد نوعه وهل يفتحه أحد بيانات الدخول المحفوظة لديك.",
        "TowerDesk picks a way to connect from what it found. Saved logins are tried for you, so you usually only change this if you know the device better. It only reads from the device and never changes anything on it.": "يختار TowerDesk طريقة الاتصال مما وجده. تُجرَّب بيانات الدخول المحفوظة تلقائياً، لذا لا تغيّر هذا غالباً إلا إذا كنت تعرف الجهاز أفضل. يقرأ فقط من الجهاز ولا يغيّر فيه شيئاً.",
        "Press": "اضغط",
        "Test connection": "اختبار الاتصال",
        "The answer appears on the right. If it fails, go back one step and change how to connect. You can still add the device and fix it later.": "تظهر النتيجة بجانب النموذج. إن فشل الاتصال فارجع خطوة وغيّر طريقة الاتصال. يمكنك إضافة الجهاز وإصلاحه لاحقاً.",
        "Give it a name you will recognise, say where it is (this groups it on a site in Topology), then add it.": "أعطِه اسماً تتعرف عليه، وحدد مكانه (يجمعه هذا في موقع ضمن الطوبولوجيا)، ثم أضفه.",
        "Next: how to connect": "التالي: طريقة الاتصال",
        "Next: check it": "التالي: تحقق منه",
        "Next: name it": "التالي: سمِّه",
        "Switch (Cisco Catalyst, MikroTik CRS, other)": "سويتش (Cisco Catalyst أو MikroTik CRS أو غيرهما)",
        "default": "الافتراضي",
        "Save the few logins and SNMP communities you use across your gear once. When you add or scan devices, TowerDesk tries them for you and picks the one that works — no need to choose a method or type a password per device. Stored encrypted; never shown again after saving.": "احفظ مرة واحدة بيانات الدخول و SNMP القليلة التي تستخدمها في أجهزتك. عند إضافة الأجهزة أو فحصها يجرّبها TowerDesk نيابةً عنك ويختار ما يعمل — دون الحاجة لاختيار الطريقة أو كتابة كلمة مرور لكل جهاز. تُحفظ مشفّرة ولا تُعرض مرة أخرى بعد الحفظ.",
        "Private ranges only, up to 256 addresses (a /24). Connect your VPN first if the tower network is remote. SNMP shows the most detail (name, model), so enable it on the devices if you can.": "النطاقات الخاصة فقط، حتى 256 عنواناً (/24). اتصل بالـ VPN أولاً إذا كانت شبكة البرج بعيدة. يعرض SNMP أكبر قدر من التفاصيل (الاسم والطراز)، لذا فعّله على الأجهزة إن أمكن.",
        "& SNMP communities on each device": "ومجتمعات SNMP على كل جهاز",
        "Live status every 10 s": "الحالة المباشرة كل 10 ثوانٍ",
        "Logged in (or SNMP) and readings such as signal and traffic are arriving.": "تم الدخول (أو SNMP) والقراءات مثل الإشارة والحركة تصل.",
        "The login works; the first readings are still coming (about 20 seconds).": "الدخول يعمل؛ والقراءات الأولى لم تصل بعد (نحو 20 ثانية).",
        "Answers ping, but TowerDesk has no login for it. Open the device and press": "يرد على ping لكن TowerDesk لا يملك دخولاً له. افتح الجهاز واضغط",
        "It answered but rejected the saved username/password.": "ردّ لكنه رفض اسم المستخدم/كلمة المرور المحفوظة.",
        "Ping works but its login page did not answer in time. Not a wrong password: the device is slow or the link to it loses packets.": "ping يعمل لكن صفحة الدخول لم ترد في الوقت المناسب. ليست كلمة مرور خاطئة: الجهاز بطيء أو الرابط إليه يفقد حزماً.",
        "No reply at all.": "لا يوجد أي رد.",
        "Open this device's card": "افتح بطاقة هذا الجهاز",
        "Open the card: connection, ping, advisor": "افتح البطاقة: الاتصال و ping والمستشار",
        "Test the connection now": "اختبر الاتصال الآن",
        "Only answers ping. TowerDesk has no working login for it, so there is no signal or traffic. Open the device and press Connect.": "يرد على ping فقط. لا يملك TowerDesk دخولاً يعمل له، لذا لا توجد إشارة أو حركة. افتح الجهاز واضغط اتصال.",
        "Nothing on this device's network answers — the VPN may be closed. Its real status is unknown.": "لا شيء على شبكة هذا الجهاز يرد — قد يكون الـ VPN مغلقاً. حالته الحقيقية غير معروفة.",
        "The device answered but rejected the saved username/password. Open the device and press Connect to enter the right one.": "ردّ الجهاز لكنه رفض اسم المستخدم/كلمة المرور المحفوظة. افتح الجهاز واضغط اتصال لإدخال الصحيحة.",
        "Ping works, but the login page did not answer in time. This is not a wrong password: the device may be overloaded, or the link to it is unstable (lost packets).": "ping يعمل لكن صفحة الدخول لم ترد في الوقت المناسب. ليست كلمة مرور خاطئة: قد يكون الجهاز مثقلاً أو الرابط إليه غير مستقر (فقد حزم).",
        "The device refused the connection: that service is switched off or uses another port.": "رفض الجهاز الاتصال: الخدمة متوقفة أو تستخدم منفذاً آخر.",
        "The device answers ping, but the chosen connection method did not work.": "يرد الجهاز على ping لكن طريقة الاتصال المختارة لم تعمل.",
        "No reply to ping or the management port.": "لا رد على ping أو منفذ الإدارة.",
        "Not checked yet.": "لم يُفحص بعد.",
        "Logged in and collecting live data (signal, traffic).": "تم الدخول وجمع البيانات الحية (الإشارة والحركة).",
        "Logged in. Waiting for the first readings (about 20 seconds).": "تم الدخول. بانتظار القراءات الأولى (نحو 20 ثانية).",
        "Wrong username or password": "اسم المستخدم أو كلمة المرور خاطئة",
        "Timed out: ping works, but the login page did not answer": "انتهت المهلة: ping يعمل لكن صفحة الدخول لم ترد",
        "Login service is closed": "خدمة الدخول مغلقة",
        "Enter the device IP address first.": "أدخل عنوان IP للجهاز أولاً.",
        "Nothing answered at this address.": "لم يرد شيء على هذا العنوان.",
        "Check the IP, that the device is on, and that your VPN is connected.": "تحقق من العنوان، ومن أن الجهاز يعمل، ومن اتصال الـ VPN.",
        "Connecting…": "جارٍ الاتصال…",
        "Form cleared.": "تم مسح النموذج.",
        "Enter an IP range first, for example 192.168.1.0/24.": "أدخل نطاق IP أولاً، مثل 192.168.1.0/24.",
        "Tick the devices you want to add first.": "حدد الأجهزة التي تريد إضافتها أولاً.",
        'Finance': 'المالية', 'Status report': 'تقرير الحالة', 'Copy text': 'انسخ النص', 'Open WhatsApp': 'افتح واتساب',
        'Tell customers…': 'أبلغ المشتركين…', 'Tell customers': 'أبلغ المشتركين', 'Planned work?': 'أعمال مجدولة؟',
        'Start maintenance': 'ابدأ الصيانة', 'End maintenance': 'أنهِ الصيانة', 'In maintenance': 'قيد الصيانة', 'End now': 'أنهِ الآن',
        'Staff accounts': 'حسابات الموظفين', 'Messages': 'الرسائل', 'Add account': 'أضف حساباً', 'Username': 'اسم المستخدم',
        'Admin': 'مدير', 'Technician': 'فني', 'Viewer': 'مشاهد', 'Notes': 'ملاحظات', 'Save note': 'احفظ الملاحظة',
        'Ports': 'المنافذ', 'Switch detail': 'تفاصيل السويتش', 'Devices behind it': 'أجهزة خلفه', 'Plugged into': 'متصل بـ', 'Errors': 'أخطاء',
        'Monthly revenue': 'الإيراد الشهري', 'Monthly costs': 'التكاليف الشهرية', 'Estimated profit': 'الربح التقديري',
        'Active subscribers': 'المشتركون الفعّالون', 'Renewals in 7 days': 'تجديدات خلال 7 أيام', 'Revenue by plan': 'الإيراد حسب الباقة',
        'Renewals coming up': 'التجديدات القادمة', 'Remind customers to renew': 'ذكّر المشتركين بالتجديد', 'Trend': 'الاتجاه',
        'Prices and costs': 'الأسعار والتكاليف', 'Save prices and costs': 'احفظ الأسعار والتكاليف', 'Add a cost': 'أضف تكلفة',
        'What is next to what': 'ما المجاور لماذا', 'Scan neighbours': 'افحص الأجهزة المجاورة', 'Seen next to it': 'يُرى بجانبه',
        'Use this': 'استخدم هذا', 'Add to site': 'أضف إلى موقع', 'Back': 'السابق', 'Find the device': 'ابحث عن الجهاز',
        'How to connect': 'طريقة الاتصال', 'Check it works': 'تحقق من عمله', 'Name it and add it': 'سمِّه وأضفه',
        'Show everything at once': 'اعرض كل شيء مرة واحدة', 'Use the step-by-step guide': 'استخدم الدليل خطوة بخطوة',
        'Design': 'التصميم', 'Yesterday': 'الأمس', 'Copy': 'نسخ', 'Sent by Telegram': 'أُرسل عبر تيليجرام', 'Telegram did not send it': 'لم يُرسله تيليجرام', 'Make a backup every day (keeps the last 14)': 'نسخة احتياطية كل يوم (تُحفظ آخر 14)', 'Folder for the daily backups': 'مجلد النسخ الاحتياطية اليومية', 'Back up now': 'انسخ الآن', 'No daily backup yet.': 'لا توجد نسخة يومية بعد.', 'A summary of yesterday each morning, at': 'ملخص الأمس كل صباح، عند', 'Send the summary of yesterday now': 'أرسل ملخص الأمس الآن', 'Search devices, customers, pages…': 'ابحث عن أجهزة ومشتركين وصفحات…',
        'Overview': 'نظرة عامة', 'Customers': 'المشتركون', 'Advisor': 'المستشار', 'More readings': 'قراءات أخرى',
        'Live data': 'بيانات حية', 'Starting…': 'جارٍ البدء…', 'Ping only': 'Ping فقط', 'Wrong login': 'دخول خاطئ', 'Not answering': 'لا يستجيب',
        'Login closed': 'الدخول مغلق', 'Login failed': 'فشل الدخول', 'No live data': 'لا توجد بيانات حية',
        'Sector traffic': 'حركة القطاعات', 'Customers, all sectors': 'العملاء، كل القطاعات', 'Customer radios': 'أجهزة العملاء',
        'Connected to sectors': 'متصلة بالقطاعات', 'Added to TowerDesk': 'مضافة إلى TowerDesk', 'Point to multipoint': 'نقطة إلى عدة نقاط',
        'Customers and setup, since TowerDesk was opened': 'العملاء والإعدادات منذ فتح TowerDesk',
        'Find a better channel': 'ابحث عن قناة أفضل', 'Change history': 'سجل التغييرات', 'Channels': 'القنوات', 'Use this channel': 'استخدم هذه القناة',
        'Apply again': 'طبّق مجدداً', 'Copy command': 'انسخ الأمر', 'Technical output': 'مخرجات تقنية', 'Clear by': 'الفاصل', 'Nearest radio': 'أقرب راديو',
        'What the check found': 'ما وجده الفحص', 'Move': 'الانتقال',
        'How TowerDesk connects to this device': 'كيف يتصل TowerDesk بهذا الجهاز', 'Change to': 'غيّر إلى', 'Connect': 'اتصل',
        'Automatic: try my saved logins': 'تلقائي: جرّب بيانات الدخول المحفوظة', 'Username and password…': 'اسم المستخدم وكلمة المرور…',
        'Ping only (no login)': 'Ping فقط (بدون دخول)', 'Cancel': 'إلغاء', 'Try and save': 'جرّب واحفظ', 'Username': 'اسم المستخدم', 'Password': 'كلمة المرور', 'Open': 'فتح',
        'Address': 'العنوان', 'Brand': 'الشركة', 'Last test': 'آخر اختبار', 'Role': 'الدور', 'Connected via': 'متصل عبر',
        'What do the status words mean?': 'ماذا تعني كلمات الحالة؟',
        'What is a site?': 'ما هو الموقع؟', 'Add to site': 'أضف إلى موقع', 'Take out of its site': 'أخرجه من موقعه', 'Untick all': 'إلغاء تحديد الكل',
        'Select all in this card': 'تحديد كل ما في هذه البطاقة', 'Gets its internet from': 'يحصل على الإنترنت من',
        'The internet (first device after my provider)': 'الإنترنت (أول جهاز بعد المزود)',
        'Step 2: name the site': 'الخطوة 2: سمِّ الموقع', 'Step 3: Add to site': 'الخطوة 3: أضف إلى الموقع',
        'Step 1: tick the boxes next to the devices that are on the same tower (or click a device row).': 'الخطوة 1: حدد المربعات بجانب الأجهزة الموجودة على نفس البرج (أو اضغط على صف الجهاز).',
        'Traceroute': 'تتبع المسار', 'sent': 'أُرسلت', 'replied': 'ردّت', 'lost': 'ضائعة', 'average': 'المتوسط', 'Step': 'الخطوة', 'Time': 'الزمن',
        'Now': 'الآن', 'Average': 'المتوسط', 'Worst': 'الأسوأ', 'now': 'الآن', 'Latency, last 10 minutes': 'زمن الاستجابة، آخر 10 دقائق',
        'Monitored directly': 'مراقب مباشرة',
        'Online —': 'متصل —', 'Offline —': 'غير متصل —', 'Needs attention —': 'يحتاج انتباه —', 'Unknown —': 'غير معروف —',
        'session online': 'الجلسة متصلة', 'No radio found': 'لم يُعثر على راديو',
        'This customer is not on any sector or OLT TowerDesk can read.': 'هذا العميل ليس على أي قطاع أو OLT يستطيع TowerDesk قراءته.',
        'Nothing looks wrong on this path.': 'لا شيء يبدو خاطئاً في هذا المسار.',
        'Nothing looks wrong on the radio or the sector. What it connects to is not set up yet, so the rest of the path is not checked.': 'لا شيء يبدو خاطئاً في الراديو أو القطاع. لم يُحدَّد بعد بماذا يتصل، لذلك لم يُفحص باقي المسار.',
        'Some devices on the path cannot be reached right now, so their state is unknown.': 'بعض الأجهزة في المسار لا يمكن الوصول إليها الآن، لذلك حالتها غير معروفة.',
        'The ONU is offline.': 'جهاز ONU غير متصل.',
        'Say what it connects to in the Link diagram to see the rest of the path.': 'حدد بماذا يتصل في مخطط الروابط لرؤية باقي المسار.',
        '✓ Claude Code on this PC is signed in.': '✓ Claude Code على هذا الكمبيوتر مسجَّل الدخول.',
        'With no key saved, Ask AI uses it (no key needed; it uses your Claude plan).': 'عند عدم حفظ مفتاح، يستخدمه زر اسأل الذكاء الاصطناعي (لا حاجة لمفتاح، ويستخدم خطة Claude الخاصة بك).',
        'Claude Code was found on this PC but is not signed in.': 'تم العثور على Claude Code على هذا الكمبيوتر لكنه غير مسجَّل الدخول.',
        'To use it instead of a key, open PowerShell, run this once, sign in with your Claude account in the browser, then reload this page:': 'لاستخدامه بدل المفتاح، افتح PowerShell ونفّذ هذا الأمر مرة واحدة، سجّل الدخول بحساب Claude في المتصفح، ثم أعد تحميل هذه الصفحة:',
        'Site cards': 'بطاقات المواقع', 'Link diagram': 'مخطط الروابط', 'Trace a customer': 'تتبّع عميل', 'Tree': 'شجرة',
        'Devices grouped by site': 'الأجهزة مرتبة حسب الموقع', 'What connects to what': 'ما يتصل بماذا',
        'Follow one customer to the internet': 'تتبّع عميل حتى الإنترنت', 'Grouped by role': 'مرتبة حسب الدور',
        'Not on a site yet': 'ليس على موقع بعد', 'Place on site': 'ضع على موقع', 'Remove from site': 'أزل من الموقع', 'Clear ticks': 'إلغاء التحديد',
        'Tick devices to place them on a site.': 'حدد الأجهزة لوضعها على موقع.',
        'None of your devices is on a site yet.': 'لا يوجد أي جهاز على موقع بعد.',
        'Site name, e.g. Hill tower': 'اسم الموقع، مثال: برج التل', 'Type a site name first.': 'اكتب اسم الموقع أولاً.',
        'Not connected yet': 'غير موصول بعد', '— not connected yet —': '— غير موصول بعد —', 'Connects to': 'يتصل بـ',
        'Internet': 'الإنترنت', 'Internet (top of the network)': 'الإنترنت (أعلى الشبكة)', 'Open in Monitoring': 'افتح في المراقبة',
        'Save': 'حفظ', 'Saving…': 'جارٍ الحفظ…', 'Find a customer': 'ابحث عن عميل',
        'Username, name, MAC, IP or serial': 'اسم المستخدم أو الاسم أو MAC أو IP أو الرقم التسلسلي',
        'Where does it go next?': 'إلى أين يذهب بعد ذلك؟', 'Open the link diagram': 'افتح مخطط الروابط',
        'Pick a customer above to see their path.': 'اختر عميلاً من الأعلى لرؤية مساره.',
        'client list not read': 'قائمة العملاء غير مقروءة', 'all good': 'كل شيء سليم', 'state unknown': 'الحالة غير معروفة',
        'Click a box to see it.': 'اضغط على مربع لعرضه.', 'Click a box to see it and change what it connects to.': 'اضغط على مربع لعرضه وتغيير ما يتصل به.',
        'Switch to Real data to change what connects to what.': 'انتقل إلى البيانات الحقيقية لتغيير ما يتصل بماذا.',
        'Sector': 'قطاع', 'Backhaul': 'رابط رئيسي', 'Router': 'راوتر', 'OLT': 'OLT',
        'Real data': 'بيانات حقيقية', 'Demo data': 'بيانات تجريبية',
        'Showing a sample tower. Click to go back to your real data.': 'تعرض برجاً تجريبياً. اضغط للعودة إلى بياناتك الحقيقية.',
        'Showing your real data. Click to switch to a sample tower for testing.': 'تعرض بياناتك الحقيقية. اضغط للتبديل إلى برج تجريبي للاختبار.',
        'Demo data: a sample tower for testing. Nothing here changes your real devices. Add Device, Alerts and Settings still use your real setup.': 'بيانات تجريبية: برج وهمي للاختبار. لا شيء هنا يغيّر أجهزتك الحقيقية. صفحات إضافة جهاز والتنبيهات والإعدادات ما زالت تستخدم إعداداتك الحقيقية.',
        'Advisor': 'المستشار', 'Check this sector': 'افحص هذا القطاع', 'Ask AI for advice': 'اطلب نصيحة الذكاء الاصطناعي',
        'AI advice': 'نصيحة الذكاء الاصطناعي', 'Likely causes': 'الأسباب المحتملة', 'To do by hand': 'يُنفَّذ يدوياً',
        'Proposed changes': 'التغييرات المقترحة', 'Setting': 'الإعداد', 'New': 'الجديد', 'Why': 'السبب', 'Risk': 'المخاطرة',
        'Frequency': 'التردد', 'Transmit power': 'قدرة الإرسال', 'Channel width': 'عرض القناة', 'by hand': 'يدوياً',
        'Apply ticked changes': 'طبّق التغييرات المحددة', 'Keep the change': 'أبقِ التغيير', 'Undo now': 'تراجع الآن',
        'Changed just now:': 'تم التغيير الآن:', 'Checking…': 'جارٍ الفحص…', 'Asking the AI…': 'جارٍ سؤال الذكاء الاصطناعي…',
        'Applying…': 'جارٍ التطبيق…', 'Keeping…': 'جارٍ الإبقاء…', 'Undoing…': 'جارٍ التراجع…',
        'Kept. The new values stay.': 'تم الإبقاء. القيم الجديدة باقية.', 'Undone. The old values are back.': 'تم التراجع. عادت القيم القديمة.',
        'Tick at least one change first.': 'حدد تغييراً واحداً على الأقل أولاً.',
        'The AI proposed no setting change for this sector.': 'لم يقترح الذكاء الاصطناعي أي تغيير في إعدادات هذا القطاع.',
        'The last change was not kept, so the radio put the old values back.': 'لم يتم إبقاء آخر تغيير، لذلك أعاد الراديو القيم القديمة.',
        'AI advisor': 'مستشار الذكاء الاصطناعي', 'Optional · needs internet': 'اختياري · يحتاج إنترنت', 'Anthropic API key': 'مفتاح Anthropic API',
        'Save key': 'حفظ المفتاح', 'Paste your key': 'الصق مفتاحك', 'Remove saved key': 'إزالة المفتاح المحفوظ',
        'Leave blank to keep the saved key': 'اتركه فارغاً للإبقاء على المفتاح المحفوظ',
        'The check reads this sector\'s live data and points at likely causes. AI advice is optional and needs a key in Settings.': 'يقرأ الفحص البيانات الحية لهذا القطاع ويشير إلى الأسباب المحتملة. نصيحة الذكاء الاصطناعي اختيارية وتحتاج مفتاحاً في الإعدادات.',
        'Test this radio (read-only)': 'اختبر هذا الراديو (قراءة فقط)', 'Checking the radio…': 'جارٍ فحص الراديو…', 'Ready': 'جاهز',
        'Experimental on Ubiquiti radios.': 'تجريبي على راديوهات Ubiquiti.',
        'Nothing is sent anywhere until you press Ask AI.': 'لا يُرسل شيء إلى أي مكان حتى تضغط اطلب نصيحة الذكاء الاصطناعي.'
    };
    Object.keys(AR_ADVISOR).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) AR[k] = AR_ADVISOR[k]; });

    // Overview status board, strip and recent changes.
    var AR_OVERVIEW = {
        'Status board': 'لوحة الحالة', 'Problems': 'المشاكل', 'Show': 'عرض', 'State': 'الحالة', 'For': 'المدة',
        'Needs a look': 'يحتاج نظرة', 'Fine': 'سليم', 'Not checked': 'لم يُفحص', 'In maintenance': 'قيد الصيانة',
        'offline': 'متوقف', 'not checked yet': 'لم يُفحص بعد', 'customers': 'مشترك', 'updated': 'آخر تحديث',
        'Customer traffic': 'حركة العملاء', 'all sectors, now': 'كل القطاعات، الآن', 'no sectors found': 'لا توجد قطاعات',
        'need a look': 'تحتاج نظرة', 'all fine': 'كل شيء سليم', 'none added yet': 'لم يُضف شيء بعد', 'on sectors': 'على القطاعات',
        'Customers cut off': 'مشتركون بلا خدمة', 'Switch': 'سويتش', 'The network right now': 'الشبكة الآن',
        'What customers are using right now, added up over all your sectors (download + upload).': 'ما يستخدمه العملاء الآن، مجموعاً على كل قطاعاتك (تنزيل + رفع).',
        'Nothing needs attention. Every reachable device looks fine.': 'لا شيء يحتاج انتباهاً. كل جهاز يمكن الوصول إليه يعمل جيداً.',
        'Add a device to start monitoring.': 'أضف جهازاً لبدء المراقبة.',
        'No customer or setup changes since TowerDesk was opened. (Devices going online or offline are not listed here.)': 'لا تغييرات في العملاء أو الإعدادات منذ فتح TowerDesk. (اتصال الأجهزة وانقطاعها لا يظهر هنا.)',
        'Customers joining or leaving a sector, devices added or removed, and radio settings changed through TowerDesk. Devices going online or offline are not listed here, so closing your VPN does not fill this list.': 'عملاء ينضمون إلى قطاع أو يغادرونه، وأجهزة تُضاف أو تُحذف، وإعدادات راديو غُيّرت عبر TowerDesk. اتصال الأجهزة وانقطاعها لا يظهر هنا، فإغلاق الـ VPN لا يملأ هذه القائمة.',
        'A short summary of the network, ready to paste into WhatsApp or Telegram': 'ملخص قصير للشبكة، جاهز للصقه في واتساب أو Telegram',
        'Copied.': 'تم النسخ.', 'Press Ctrl+C to copy.': 'اضغط Ctrl+C للنسخ.', 'A device': 'جهاز',
        'was added': 'أُضيف', 'was removed': 'حُذف', 'the radio change was kept': 'تم إبقاء تغيير الراديو',
        'answers ping, but the saved username/password is wrong': 'يرد على ping لكن اسم المستخدم/كلمة المرور المحفوظة خطأ',
        'answers ping, but its login page is not responding (timed out)': 'يرد على ping لكن صفحة الدخول لا تستجيب (انتهت المهلة)',
        'answers ping, but its login port is closed': 'يرد على ping لكن منفذ الدخول مغلق',
        'answers ping, but the login did not work': 'يرد على ping لكن الدخول لم ينجح'
    };
    Object.keys(AR_OVERVIEW).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) AR[k] = AR_OVERVIEW[k]; });

    // Speed check page and the shared menu.
    var AR_SPEED = {
        'Speed check': 'فحص السرعة', 'Set up a device': 'إعداد جهاز', 'Topology': 'المخطط', 'Run a check': 'إجراء فحص',
        'From this computer': 'من هذا الحاسوب', 'From the main router': 'من الراوتر الرئيسي', 'Start speed check': 'ابدأ فحص السرعة',
        'Earlier checks': 'الفحوصات السابقة', 'The last 50': 'آخر 50', 'Settings': 'الإعدادات', 'Admin': 'المدير', 'Technician': 'فني', 'Viewer': 'مشاهد',
        'Path': 'المسار', 'Measured': 'المقاس', 'Should get': 'المفروض', 'Verdict': 'النتيجة', 'Came from': 'المصدر', 'Test file address': 'عنوان ملف الاختبار',
        'Expected Mb/s': 'المتوقع ميغابت/ث', 'PPPoE test account': 'حساب PPPoE للاختبار', 'Its password': 'كلمة المرور', 'Main router': 'الراوتر الرئيسي',
        'Port that faces the provider': 'المنفذ المتصل بالمزوّد', 'Save settings': 'حفظ الإعدادات', 'Saved.': 'تم الحفظ.', 'Done.': 'تم.',
        'Full speed': 'سرعة كاملة', 'Too slow': 'أبطأ من المطلوب', 'Far below the others': 'أقل بكثير من غيره', 'Path not confirmed': 'المسار غير مؤكد',
        'Could not download': 'تعذّر التنزيل', 'Not set': 'غير محدد', 'not set': 'غير محدد', 'Copy text': 'نسخ النص', 'Send by WhatsApp': 'إرسال عبر واتساب',
        'Copied.': 'تم النسخ.', 'When': 'الوقت', 'From': 'من', 'Result': 'النتيجة', 'Slowest path': 'أبطأ مسار', 'Main router ': 'الراوتر الرئيسي',
        'This computer': 'هذا الحاسوب', 'Provider side fine': 'جهة المزوّد سليمة', 'Provider side slow': 'جهة المزوّد بطيئة', 'Not every path checked': 'لم تُفحص كل المسارات',
        'No checks yet.': 'لا توجد فحوصات بعد.', 'in its address list': 'ضمن قائمة عناوينه', 'Choose…': 'اختر…',
        'Measured': 'تم القياس', 'Measured, not judged': 'تم القياس دون حكم', 'Enter the speed your provider gives to judge it': 'أدخل السرعة التي يعطيها المزوّد للحكم عليه',
        'Far below the other cache paths': 'أقل بكثير من مسارات الكاش الأخرى', 'No test file set yet': 'لم يُحدَّد ملف اختبار بعد',
        'How fast is each path right now? TowerDesk downloads from GGC, FNA, Akamai, Cloudflare and abroad through a PPPoE test connection that nobody else shares. Speeds change with the hour: check every hour to see the busy times.': 'ما سرعة كل مسار الآن؟ يقوم TowerDesk بالتنزيل من GGC وFNA وAkamai وCloudflare ومن الخارج عبر اتصال PPPoE للاختبار لا يشاركه أحد. تتغير السرعات حسب الساعة: افحص كل ساعة لترى أوقات الذروة.',
        'Connect this computer to your provider\'s line and dial the PPPoE test account first. Nothing on your routers changes.': 'وصّل هذا الحاسوب بخط المزوّد واتصل بحساب PPPoE للاختبار أولاً. لا يتغيّر شيء في الراوترات.',
        'The main MikroTik opens a short PPPoE test session itself, downloads, and removes it again. Works from anywhere.': 'يفتح الميكروتك الرئيسي جلسة PPPoE قصيرة للاختبار بنفسه، ويقوم بالتنزيل ثم يحذفها. يعمل من أي مكان.',
        'Expected speeds are optional. Ask your provider what the test account should get on each path and type it here: each result then gets a clear verdict.': 'السرعات المتوقعة اختيارية. اسأل المزوّد عن السرعة المفروضة لحساب الاختبار على كل مسار واكتبها هنا: عندها تحصل كل نتيجة على حكم واضح.',
        'Saved encrypted. Leave empty to keep the saved one.': 'تُحفظ مشفّرة. اتركها فارغة للإبقاء على المحفوظة.',
        'The MikroTik connected to your provider. Used for router checks and for the address lists.': 'الميكروتك المتصل بالمزوّد. يُستخدم لفحص الراوتر ولقوائم العناوين.',
        'This computer is not on a PPPoE connection': 'هذا الحاسوب ليس على اتصال PPPoE',
        'Dial the PPPoE test account on this computer first. Nothing on your routers changes.': 'اتصل بحساب PPPoE للاختبار على هذا الحاسوب أولاً. لا يتغيّر شيء في الراوترات.',
        'The main MikroTik opens a short test session itself. Works from anywhere.': 'يفتح الميكروتك الرئيسي جلسة اختبار قصيرة بنفسه. يعمل من أي مكان.',
        'The last 50 · click one to see it again': 'آخر 50 · اضغط على فحص لعرضه مجدداً', 'Last check:': 'آخر فحص:', 'Loading…': 'جارٍ التحميل…',
        'Speed check settings': 'إعدادات فحص السرعة', 'Paths': 'المسارات', 'For checks from the main router': 'لفحوصات الراوتر الرئيسي', 'Save': 'حفظ', 'Cancel': 'إلغاء',
        'Test file': 'ملف الاختبار', 'Address list': 'قائمة العناوين', 'Use the suggested file': 'استخدم الملف المقترح', 'Not set: ask your provider for a file on this path': 'غير محدد: اطلب من المزوّد ملفاً على هذا المسار',
        'Expected speeds are optional: ask your provider what the test account should get on each path. With them, each result gets a clear verdict.': 'السرعات المتوقعة اختيارية: اسأل المزوّد عن السرعة المفروضة لحساب الاختبار على كل مسار. عندها تحصل كل نتيجة على حكم واضح.',
        'Only used by "From the main router". The test runs in RouterOS safe mode over SSH: if the router loses contact with TowerDesk, it undoes the test by itself.': 'يُستخدم فقط في "من الراوتر الرئيسي". يجري الفحص في الوضع الآمن لـ RouterOS عبر SSH: إذا فقد الراوتر الاتصال بـ TowerDesk يتراجع عن الفحص بنفسه.',
        'The MikroTik connected to your provider. Also used for the address lists.': 'الميكروتك المتصل بالمزوّد. يُستخدم أيضاً لقوائم العناوين.',
        'of': 'من أصل', 'expected': 'متوقعة', 'Waiting': 'بالانتظار', 'Testing…': 'جارٍ الفحص…',
        'Not from its path': 'ليس من مساره', 'Look and data': 'المظهر والبيانات', 'Saved on this computer': 'محفوظ على هذا الحاسوب', 'Data': 'البيانات', 'Language': 'اللغة', 'Light or dark': 'فاتح أو داكن', 'Design': 'التصميم', 'Set up a Cisco switch': 'إعداد سويتش Cisco', 'Is it down?': 'هل الخدمة متوقفة؟', 'All measured': 'تم قياس الكل', 'Some failed': 'تعذّر بعضها', 'Nothing measured': 'لم يُقَس شيء',
        'The path was measured.': 'تم قياس المسار.',
        'Each path has a test file and up to 4 backups (another address or IP). A check tries them in order until one downloads.': 'لكل مسار ملف اختبار وحتى 4 ملفات احتياطية (عنوان أو IP آخر). يجربها الفحص بالترتيب حتى ينجح أحدها.',
        'Every hour': 'كل ساعة', 'Check every hour…': 'افحص كل ساعة…', 'Check every hour': 'افحص كل ساعة', 'Start checking every hour': 'ابدأ الفحص كل ساعة', 'Stop': 'إيقاف',
        'Leave this PC on and TowerDesk checks by itself at 1:00, 2:00, 3:00… Come back later and read the whole day hour by hour.': 'اترك هذا الحاسوب يعمل وسيفحص TowerDesk بنفسه عند الساعة 1:00 و2:00 و3:00… وعند عودتك تقرأ اليوم كله ساعة بساعة.',
        'Checking every hour from this computer': 'يفحص كل ساعة من هذا الحاسوب', 'Checking every hour from the main router': 'يفحص كل ساعة من الراوتر الرئيسي',
        'Since': 'منذ', 'next check at': 'الفحص التالي عند', 'last:': 'الأخير:', 'Before you leave the PC:': 'قبل أن تترك الحاسوب:', '(change it with the choice above)': '(غيّره من الاختيار في الأعلى)',
        'Keep this PC switched on, plugged in, and on the PPPoE test connection.': 'أبقِ هذا الحاسوب يعمل وموصولاً بالشاحن وعلى اتصال PPPoE للاختبار.',
        'Keep TowerDesk running. You can close this page.': 'أبقِ TowerDesk يعمل. يمكنك إغلاق هذه الصفحة.',
        'Keep this PC switched on and TowerDesk running. You can close this page.': 'أبقِ هذا الحاسوب وTowerDesk يعملان. يمكنك إغلاق هذه الصفحة.',
        'On a laptop keep the lid open, or set "When I close the lid" to "Do nothing" in Windows.': 'في الحاسوب المحمول أبقِ الغطاء مفتوحاً، أو اجعل "عند إغلاق الغطاء" على "لا تفعل شيئاً" في ويندوز.',
        'Every hour the main router adds the PPPoE test session in safe mode, checks, and removes it again.': 'كل ساعة يضيف الراوتر الرئيسي جلسة PPPoE للاختبار في الوضع الآمن، ويفحص، ثم يزيلها.',
        'Writing to routers must stay switched on.': 'يجب أن تبقى الكتابة على الراوترات مفعّلة.',
        'TowerDesk stops Windows from going to sleep until you press Stop.': 'يمنع TowerDesk ويندوز من السكون حتى تضغط إيقاف.',
        'First check at': 'أول فحص عند', '. Each result is kept, so you can read the day hour by hour.': '. تُحفظ كل نتيجة لتقرأ اليوم ساعة بساعة.',
        'Hour by hour': 'ساعة بساعة', 'Hour': 'الساعة', 'Earlier day': 'اليوم السابق', 'Later day': 'اليوم التالي', 'No checks on this day.': 'لا توجد فحوصات في هذا اليوم.',
        'No check in this hour (the PC was off, asleep, or the hourly check was not on)': 'لا يوجد فحص في هذه الساعة (كان الحاسوب مطفأً أو في وضع السكون، أو لم يكن الفحص كل ساعة مفعّلاً)',
        'Did not run': 'لم يُجرَ', 'Every hour · This computer': 'كل ساعة · هذا الحاسوب', 'Every hour · Main router': 'كل ساعة · الراوتر الرئيسي',
        'Windows may still go to sleep: set Sleep to "Never" in Windows power settings while this runs.': 'قد يدخل ويندوز في السكون: اجعل السكون "أبداً" في إعدادات الطاقة أثناء التشغيل.',
        'The hourly check at': 'الفحص كل ساعة عند', 'did not run:': 'لم يُجرَ:', 'Backup': 'الاحتياطي', 'used: the main file did not answer.': 'استُخدم: الملف الرئيسي لم يستجب.',
        '+ Add a backup file': '+ أضف ملفاً احتياطياً', 'Remove this backup': 'احذف هذا الاحتياطي', 'Downdetector ↗': 'Downdetector ↗', 'Could not read the status page': 'تعذّرت قراءة صفحة الحالة',
        'From the service\'s own status page': 'من صفحة الحالة الرسمية للخدمة', 'Could not change it.': 'تعذّر التغيير.',
        'Reading the main router…': 'جارٍ قراءة الراوتر الرئيسي…', 'Opening safe mode…': 'جارٍ فتح الوضع الآمن…',
        'Starting the PPPoE test session (safe mode)…': 'جارٍ تشغيل جلسة PPPoE للاختبار (الوضع الآمن)…',
        'Leaving safe mode: undoing the test settings…': 'جارٍ الخروج من الوضع الآمن: إلغاء إعدادات الفحص…', 'Checking where each file came from…': 'جارٍ التحقق من مصدر كل ملف…', 'Runs in safe mode on': 'يجري في الوضع الآمن على',
        'A PPPoE test session can upset a master, slave or other configuration. TowerDesk makes the change in RouterOS safe mode and never saves it: when the test ends it is undone, and if the router loses contact with TowerDesk during the test, RouterOS undoes it by itself.': 'قد تؤثر جلسة PPPoE للاختبار على إعدادات الماستر أو السلايف أو غيرها. يجري TowerDesk التغيير في الوضع الآمن لـ RouterOS ولا يحفظه أبداً: عند انتهاء الفحص يُلغى، وإذا فقد الراوتر الاتصال بـ TowerDesk أثناء الفحص يلغيه RouterOS بنفسه.',
        'Where the test runs': 'مكان إجراء الفحص', 'Where the file came from': 'مصدر الملف', 'Reading the main router…': 'جارٍ قراءة الراوتر الرئيسي…', 'Saving…': 'جارٍ الحفظ…',
        'Check the highlighted fields.': 'تحقق من الحقول المحددة.', 'Could not reach TowerDesk.': 'تعذّر الوصول إلى TowerDesk.', 'Could not copy.': 'تعذّر النسخ.', 'The speed check failed.': 'فشل فحص السرعة.',
        'Writing to routers is switched off. An admin can switch it on in Settings (Device setup).': 'الكتابة على الراوترات متوقفة. يمكن للمدير تشغيلها من الإعدادات (إعداد الأجهزة).',
        'Every path is at full speed. The provider side is fine: the problem is in your network or at the customer.': 'كل المسارات بالسرعة الكاملة. جهة المزوّد سليمة: المشكلة في شبكتك أو عند المشترك.',
        'This computer was not on a PPPoE connection, so the result includes your whole office network, not only the provider. Dial the PPPoE test account and check again.': 'لم يكن هذا الحاسوب على اتصال PPPoE، لذا تشمل النتيجة شبكة مكتبك كلها وليس المزوّد فقط. اتصل بحساب PPPoE للاختبار وأعد الفحص.'
    };
    Object.keys(AR_SPEED).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) AR[k] = AR_SPEED[k]; });

    // Device card on Monitoring: top line, notes, interfaces, connection box and SNMP setup.
    var AR_CARD = {
        'Not identified yet': 'لم يُتعرّف عليه بعد', 'Switch': 'سويتش', 'ONU': 'ONU', 'Last test failed:': 'فشل آخر اختبار:',
        'the device rejected the saved username and password': 'رفض الجهاز اسم المستخدم وكلمة المرور المحفوظين',
        'ping works, but the login did not answer in time': 'يرد على ping، لكن الدخول لم يرد في الوقت',
        'that login service is closed on the device': 'خدمة الدخول هذه مغلقة على الجهاز', 'The last test failed.': 'فشل آخر اختبار.',
        'Choose an interface to see its graph.': 'اختر منفذاً لرؤية رسمه البياني.',
        'No traffic history for this interface yet': 'لا يوجد سجل حركة لهذا المنفذ بعد',
        'Note': 'ملاحظة', 'Add a note': 'أضف ملاحظة', 'Edit the note': 'عدّل الملاحظة',
        'Where it is, who installed it. Never passwords.': 'أين هو ومن ركّبه. لا تكتب كلمات مرور أبداً.',
        'Automatic': 'تلقائي', 'Login': 'دخول', 'SNMP': 'SNMP', 'Community': 'Community', 'Community name': 'اسم الـ Community',
        'Login or SNMP': 'دخول أو SNMP', 'A new one…': 'واحد جديد…',
        'Try all my saved logins': 'جرّب كل بيانات الدخول المحفوظة', 'Try all my saved communities': 'جرّب كل الـ communities المحفوظة',
        'Also save it for my other devices': 'احفظه أيضاً لأجهزتي الأخرى', 'Use ping only': 'استخدم ping فقط',
        'Trying…': 'جارٍ التجربة…', 'Switching…': 'جارٍ التبديل…', 'Nothing is saved yet.': 'لا شيء محفوظ بعد.',
        'Looking up what you saved…': 'جارٍ البحث عما حفظته…',
        'TowerDesk tries each saved login and SNMP community on this device and keeps the first one that works.': 'يجرّب TowerDesk كل بيانات دخول وكل SNMP community محفوظة على هذا الجهاز ويُبقي أول واحدة تعمل.',
        'You have not saved a login or an SNMP community yet. To add one, choose Login or SNMP, type it, and tick “Also save it for my other devices”.': 'لم تحفظ بيانات دخول أو SNMP community بعد. لإضافة واحدة اختر دخول أو SNMP، واكتبها، وحدّد «احفظه أيضاً لأجهزتي الأخرى».',
        'TowerDesk stops logging in. You still see whether it is up and how fast it answers, but no signal and no traffic.': 'يتوقف TowerDesk عن الدخول. سترى هل الجهاز يعمل وسرعة رده، لكن بلا إشارة وبلا حركة.',
        'Most devices use public until someone changes it.': 'معظم الأجهزة تستخدم public ما لم يغيّرها أحد.',
        'You have no saved SNMP communities yet. Type the one for this device.': 'لا توجد SNMP communities محفوظة بعد. اكتب الخاصة بهذا الجهاز.',
        'You have no saved logins yet. Type the one for this device.': 'لا توجد بيانات دخول محفوظة بعد. اكتب الخاصة بهذا الجهاز.',
        'What to do with SNMP': 'ماذا تفعل بـ SNMP', 'I know the community': 'أعرف الـ community',
        'Set up a new one for TowerDesk': 'أنشئ واحدة جديدة لـ TowerDesk',
        'Looking inside the device…': 'جارٍ الفحص داخل الجهاز…',
        'SNMP is switched off on this device.': 'SNMP مطفأ على هذا الجهاز.', 'SNMP is on.': 'SNMP يعمل.',
        'TowerDesk adds a read-only community for itself and switches to it. Nothing else changes.': 'يضيف TowerDesk لنفسه community للقراءة فقط ثم ينتقل إليها. لا يتغير شيء آخر.',
        'See what it will change': 'اعرض ما سيتغير', 'Set up SNMP': 'إعداد SNMP', 'Setting up…': 'جارٍ الإعداد…',
        'Writing is switched off. An admin can switch it on in Settings (Device setup).': 'الكتابة متوقفة. يمكن للمدير تشغيلها من الإعدادات (إعداد الأجهزة).',
        'Type a community anyway': 'اكتب community على أي حال', 'Loading the preview…': 'جارٍ تحميل المعاينة…',
        'Could not load the preview.': 'تعذّر تحميل المعاينة.', 'Nothing to change.': 'لا شيء لتغييره.',
        'Setup needs the preview first, and it could not be loaded.': 'الإعداد يحتاج المعاينة أولاً، وتعذّر تحميلها.',
        'Add a read-only SNMP community to this device and switch TowerDesk to it?': 'إضافة SNMP community للقراءة فقط إلى هذا الجهاز وتحويل TowerDesk إليها؟',
        'Setting up SNMP on the device…': 'جارٍ إعداد SNMP على الجهاز…',
        'SNMP is on and TowerDesk now reads this device with it.': 'SNMP يعمل الآن ويقرأ TowerDesk هذا الجهاز به.',
        'SNMP was set up, but TowerDesk could not read the device with it yet.': 'تم إعداد SNMP، لكن TowerDesk لم يستطع قراءة الجهاز به بعد.',
        'SNMP is on. TowerDesk keeps the connection it had.': 'SNMP يعمل. يُبقي TowerDesk على الاتصال الذي كان لديه.',
        'Setting up SNMP is not available in this version yet.': 'إعداد SNMP غير متاح في هذا الإصدار بعد.',
        'Setting up SNMP did not work.': 'لم ينجح إعداد SNMP.',
        'That did not work. Looking inside the device…': 'لم ينجح ذلك. جارٍ الفحص داخل الجهاز…',
        'SNMP is switched off on this device. Press Set up SNMP to switch it on.': 'SNMP مطفأ على هذا الجهاز. اضغط إعداد SNMP لتشغيله.',
        'SNMP is on, but it did not accept that community. Type the right one, or set up a new one for TowerDesk.': 'SNMP يعمل، لكنه لم يقبل هذه الـ community. اكتب الصحيحة، أو أنشئ واحدة جديدة لـ TowerDesk.',
        'SNMP is on, but it did not accept that community. Check the community and try again.': 'SNMP يعمل، لكنه لم يقبل هذه الـ community. تحقق منها وحاول مجدداً.',
        'SNMP is on, but it did not accept any of your saved communities. Type the right one, or set up a new one for TowerDesk.': 'SNMP يعمل، لكنه لم يقبل أياً من الـ communities المحفوظة. اكتب الصحيحة، أو أنشئ واحدة جديدة لـ TowerDesk.',
        'SNMP is on, but it did not accept any of your saved communities. Check the community and try again.': 'SNMP يعمل، لكنه لم يقبل أياً من الـ communities المحفوظة. تحقق منها وحاول مجدداً.',
        'Now watched with ping only.': 'يُراقب الآن بـ ping فقط.', 'Switching to ping only…': 'جارٍ التبديل إلى ping فقط…',
        'Trying it on this device…': 'جارٍ تجربته على هذا الجهاز…', 'Trying what you saved. This can take a minute.': 'جارٍ تجربة ما حفظته. قد يستغرق دقيقة.',
        'Connected.': 'تم الاتصال.', 'Type the community name.': 'اكتب اسم الـ community.'
    };
    Object.keys(AR_CARD).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) AR[k] = AR_CARD[k]; });

    // "20h 12m" -> "20 س 12 د" (d = ي, h = س, m = د, s = ث). Anything else is returned unchanged.
    var DUR = { d: 'ي', h: 'س', m: 'د', s: 'ث' };
    function dur(t) {
        return /^\d+[dhms](?: \d+[dhms])?$/.test(t) ? t.replace(/(\d+)([dhms])/g, function (all, n, u) { return n + ' ' + DUR[u]; }) : t;
    }

    // Readings such as "-27 dBm, CCQ 60%" kept left to right inside an Arabic sentence (LRI ... PDI).
    function iso(t) { return String.fromCharCode(0x2066) + t + String.fromCharCode(0x2069); }

    var PATTERNS = [
        // Overview (before the general "on ..." and "N customers" patterns below).
        [/^on (\d+) sectors?$/, function (m) { return 'على ' + m[1] + ' قطاع'; }],
        [/^(\d+) not checked$/, function (m) { return m[1] + ' لم يُفحص'; }],
        [/^(\d+) down$/, function (m) { return m[1] + ' متوقف'; }],
        [/^(\d+) needs? a look$/, function (m) { return m[1] + ' تحتاج نظرة'; }],
        [/^(\d+) customers? cut off$/, function (m) { return m[1] + ' مشترك بلا خدمة'; }],
        [/^(\d+) customers? behind it$/, function (m) { return m[1] + ' مشترك خلفه'; }],
        [/^(\d+) customers? offline$/, function (m) { return m[1] + ' مشترك غير متصل'; }],
        [/^offline for (.+)$/, function (m) { return 'متوقف منذ ' + dur(m[1]); }],
        [/^in maintenance until (\S+)(?: \((.+)\))?$/, function (m) { return 'قيد الصيانة حتى ' + m[1] + (m[2] ? ' (' + m[2] + ')' : ''); }],
        [/^(\d+) customer radios? (joined|left) \(now (\d+)\)$/, function (m) { return (m[2] === 'joined' ? 'انضم ' : 'غادر ') + m[1] + ' جهاز عميل (الآن ' + m[3] + ')'; }],
        [/^is now seen next to (.+) \(before: (.+)\)$/, function (m) { return 'يُرى الآن بجانب ' + m[1] + ' (سابقاً: ' + m[2] + ')'; }],
        [/^connected to (.+) \(from the neighbour scan\)$/, function (m) { return 'متصل بـ ' + m[1] + ' (من فحص الأجهزة المجاورة)'; }],
        [/^(\d+) items?$/, function (m) { return m[1] + ' عنصر'; }],
        [/^and (\d+) more$/, function (m) { return 'و ' + m[1] + ' أخرى'; }],
        [/^Live · updated (\d+)s ago$/, function (m) { return 'مباشر · آخر تحديث قبل ' + m[1] + ' ث'; }],
        [/^Checked every (\d+) s · last 10 minutes shown$/, function (m) { return 'فحص كل ' + m[1] + ' ث · عرض آخر 10 دقائق'; }],
        [/^(\d+)% of devices$/, function (m) { return m[1] + '% من الأجهزة'; }],
        [/^(\d+)% of accounts$/, function (m) { return m[1] + '% من الحسابات'; }],
        [/^of (\d+) accounts$/, function (m) { return 'من ' + m[1] + ' حساب'; }],
        [/^(\d+) online$/, function (m) { return m[1] + ' متصل'; }],
        [/^(\d+) offline$/, function (m) { return m[1] + ' غير متصل'; }],
        [/^(\d+) unknown$/, function (m) { return m[1] + ' غير معروف'; }],
        [/^(\d+) devices · grouped by role$/, function (m) { return m[1] + ' جهاز · مرتبة حسب الدور'; }],
        [/^Version (.+)$/, function (m) { return 'الإصدار ' + m[1]; }],
        [/^Source: (.+)$/, function (m) { return 'المصدر: ' + m[1]; }],
        [/^weak radio link: (.+)$/, function (m) { return 'إشارة ضعيفة: ' + iso(m[1]); }],
        [/^weak link signal, (.+)$/, function (m) { return 'إشارة الرابط ضعيفة، ' + iso(m[1]); }],
        [/^link at (\d+)% of its capacity$/, function (m) { return 'الرابط عند ' + m[1] + '% من سعته'; }],
        [/^CPU at (\d+)%$/, function (m) { return 'المعالج عند ' + m[1] + '%'; }],
        [/^Weak radio link: (.+)\.$/, function (m) { return 'رابط راديو ضعيف: ' + iso(m[1]) + '.'; }],
        [/^Weak fibre signal or a hot ONU: (.+)\.$/, function (m) { return 'إشارة ليف ضعيفة أو ONU ساخن: ' + iso(m[1]) + '.'; }],
        [/^(.+) is offline\. Everything behind it is affected\.$/, function (m) { return m[1] + ' غير متصل. كل ما خلفه متأثر.'; }],
        [/^The customer's PPPoE session is offline( although their radio is connected)?\.$/, function (m) { return 'جلسة PPPoE للعميل غير متصلة' + (m[1] ? ' رغم أن الراديو متصل' : '') + '.'; }],
        [/^(.+) needs attention\.$/, function (m) { return m[1] + ' يحتاج انتباه.'; }],
        [/^(\d+) min ago$/, function (m) { return 'قبل ' + m[1] + ' دقيقة'; }],
        [/^(\d+) s ago$/, function (m) { return 'قبل ' + m[1] + ' ث'; }],
        [/^Master end only$/, function () { return 'طرف الماستر فقط'; }],
        [/^Slave end only$/, function () { return 'طرف السلايف فقط'; }],
        [/^Step (\d) of (\d)\.$/, function (m) { return 'الخطوة ' + m[1] + ' من ' + m[2] + '.'; }],
        [/^● (Live data|Starting…|Ping only|Wrong login|Not answering|Login closed|Login failed|Offline|Checking…|Unreachable|No live data)(?: · (\d+) ms)?$/, function (m) { return '● ' + (exact(m[1]) || m[1]) + (m[2] ? ' · ' + m[2] + ' مللي ثانية' : ''); }],
        [/^Web UI reachable: (.+)$/, function (m) { return 'واجهة الويب متاحة: ' + m[1]; }],
        [/^Added (\d+) devices?\.(?: Not added: (.*))?$/, function (m) { return 'تمت إضافة ' + m[1] + ' جهاز.' + (m[2] ? ' لم تُضف: ' + m[2] : ''); }],
        [/^Adding (\d+) of (\d+) \((.+?)\)(, trying saved logins…|…)$/, function (m) { return 'جارٍ إضافة ' + m[1] + ' من ' + m[2] + ' (' + m[3] + ')' + (m[4].indexOf('trying') >= 0 ? '، تجربة بيانات الدخول المحفوظة…' : '…'); }],
        [/^Scanning (.+?) \(ping, SSH, Telnet, Web, SNMP, MikroTik\)…$/, function (m) { return 'جارٍ فحص ' + m[1] + ' (ping وSSH وTelnet والويب وSNMP وMikroTik)…'; }],
        [/^(\d+) costs? entered$/, function (m) { return m[1] + ' تكاليف مُدخلة'; }],
        [/^(\d+) ended, (\d+) switched off$/, function (m) { return m[1] + ' منتهية، ' + m[2] + ' متوقفة'; }],
        [/^(.+) at stake$/, function (m) { return m[1] + ' معرّضة للفقد'; }],
        [/^(\d+) customers?$/, function (m) { return m[1] + ' مشترك'; }],
        [/^Ending within 7 days \((\d+)\)$/, function (m) { return 'تنتهي خلال 7 أيام (' + m[1] + ')'; }],
        [/^Ended in the last 30 days \((\d+)\)$/, function (m) { return 'انتهت خلال آخر 30 يوماً (' + m[1] + ')'; }],
        [/^ends in (\d+) days?$/, function (m) { return 'تنتهي بعد ' + m[1] + ' يوم'; }],
        [/^ends today$/, function () { return 'تنتهي اليوم'; }],
        [/^ended (\d+) days? ago$/, function (m) { return 'انتهت منذ ' + m[1] + ' يوم'; }],
        [/^From (\S+) to (\S+): monthly revenue went from (.+) to (.+), active subscribers from (\d+) to (\d+)\.$/, function (m) { return 'من ' + m[1] + ' إلى ' + m[2] + ': تغيّر الإيراد الشهري من ' + m[3] + ' إلى ' + m[4] + '، والمشتركون الفعّالون من ' + m[5] + ' إلى ' + m[6] + '.'; }],
        [/^(.+), (Online|Offline|Needs attention|State unknown)$/, function (m) { return m[1] + '، ' + { 'Online': 'يعمل', 'Offline': 'غير متصل', 'Needs attention': 'يحتاج انتباهاً', 'State unknown': 'الحالة غير معروفة' }[m[2]]; }],
        [/^Seen next to it \((\d+)\)$/, function (m) { return 'يُرى بجانبه (' + m[1] + ')'; }],
        [/^Seen on your network, not added \((\d+)\)$/, function (m) { return 'يُرى على شبكتك وغير مضاف (' + m[1] + ')'; }],
        [/^Read from (\d+) of (\d+) routers?\/switch(?:es)?, (.+) ago\.$/, function (m) { return 'قُرئت من ' + m[1] + ' من ' + m[2] + ' راوتر/سويتش، منذ ' + m[3] + '.'; }],
        [/^directly(?: on (.+))?$/, function (m) { return 'مباشرة' + (m[1] ? ' على ' + m[1] : ''); }],
        [/^on the same wire(?: \((.+)\))?$/, function (m) { return 'على نفس السلك' + (m[1] ? ' (' + m[1] + ')' : ''); }],
        [/^seen by (.+)$/, function (m) { return 'يراه ' + m[1]; }],
        [/^Use all (\d+) suggestions?$/, function (m) { return 'استخدم كل الاقتراحات (' + m[1] + ')'; }],
        [/^(\d+) devices? behind it(?: and about (\d+) customers?)?$/, function (m) { return m[1] + ' جهاز خلفه' + (m[2] ? ' ونحو ' + m[2] + ' مشترك' : ''); }],
        [/^about (\d+) customers?(\.?)$/, function (m) { return 'نحو ' + m[1] + ' مشترك' + m[2]; }],
        [/^Customers \((\d+)\)$/, function (m) { return 'المشتركون (' + m[1] + ')'; }],
        [/^Fibre customers \((\d+)\)$/, function (m) { return 'مشتركو الألياف (' + m[1] + ')'; }],
        [/^Ports \((\d+)\)$/, function (m) { return 'المنافذ (' + m[1] + ')'; }],
        [/^More readings \((\d+)\)$/, function (m) { return 'قراءات أخرى (' + m[1] + ')'; }],
        [/^Customers \((\d+), (\d+) with a phone number\)$/, function (m) { return 'المشتركون (' + m[1] + '، منهم ' + m[2] + ' لديهم رقم هاتف)'; }],
        [/^(\d+) of (\d+) ports have a cable plugged in\. (.*)$/, function (m) { return m[1] + ' من ' + m[2] + ' منافذ فيها كيبل موصول. ' + (exact(m[3]) || m[3]); }],
        [/^(\d+) selected$/, function (m) { return m[1] + ' محدد'; }],
        [/^(\d+) of (\d+) online$/, function (m) { return m[1] + ' من ' + m[2] + ' متصل'; }],
        [/^(\d+) need attention$/, function (m) { return m[1] + ' تحتاج انتباه'; }],
        [/^(\d+) devices?$/, function (m) { return m[1] + ' جهاز'; }],
        [/^(\d+) sectors?$/, function (m) { return m[1] + ' قطاع'; }],
        [/^(\d+) clients?$/, function (m) { return m[1] + ' عميل'; }],
        [/^(\d+) customers?(?: \((\d+) sectors? not read\))?$/, function (m) { return m[1] + ' عميل' + (m[2] ? ' (' + m[2] + ' قطاع غير مقروء)' : ''); }],
        [/^(\d+)\/(\d+) ONUs online$/, function (m) { return m[1] + '/' + m[2] + ' ONU متصل'; }],
        [/^Placed on (.+)\.$/, function (m) { return 'تم الوضع على ' + m[1] + '.'; }],
        [/^No customer matches “(.+)”\.$/, function (m) { return 'لا يوجد عميل يطابق “' + m[1] + '”.'; }],
        [/^Select (.+)$/, function (m) { return 'تحديد ' + m[1]; }],
        [/^weak fibre signal: (.+)$/, function (m) { return 'إشارة الليف ضعيفة: ' + iso(m[1]); }],
        [/^(\d+) ONUs$/, function (m) { return m[1] + ' ONU'; }],
        [/^(\d+) ONUs on (.+)$/, function (m) { return m[1] + ' ONU على ' + m[2]; }],
        [/^(\d+) matched to a SAS user$/, function (m) { return m[1] + ' مطابقة لمستخدم SAS'; }],
        [/^(\d+) with weak light$/, function (m) { return m[1] + ' بإشارة ضوئية ضعيفة'; }],
        [/^showing the (\d+) weakest$/, function (m) { return 'عرض أضعف ' + m[1]; }],
        [/^(.+) \(([\d.]+)\) is not responding$/, function (m) { return m[1] + ' (' + m[2] + ') لا يستجيب'; }],
        [/^(.+) latency is high \((\d+) ms average\)$/, function (m) { return 'زمن استجابة ' + m[1] + ' مرتفع (المتوسط ' + m[2] + ' مللي ثانية)'; }],
        [/^Radios with no SAS user \((\d+)\)$/, function (m) { return 'راديوهات بلا مستخدم SAS (' + m[1] + ')'; }],
        [/^on (Sector .+|.+)$/, function (m) { return 'على ' + m[1]; }],
        [/^Select (.+)$/, function (m) { return 'تحديد ' + m[1]; }],
        [/^Remove (.+)$/, function (m) { return 'إزالة ' + m[1]; }],
        [/^Traffic, peak (.+)$/, function (m) { return 'الحركة، الذروة ' + m[1]; }],
        [/^peak (.+)$/, function (m) { return 'الذروة ' + m[1]; }],
        [/^Replies to ping \((\d+) ms\)$/, function (m) { return 'يرد على ping (' + m[1] + ' مللي ثانية)'; }],
        [/^Router login OK · (\d+) devices connected$/, function (m) { return 'دخول الراوتر ناجح · ' + m[1] + ' أجهزة متصلة'; }],
        [/^Reachable · (\d+) ms$/, function (m) { return 'قابل للوصول · ' + m[1] + ' مللي ثانية'; }],
        // Overview: a device name in front, so these come last ("Sector1 and 2 more behind it", "offline 20h 12m").
        [/^(.+) and (\d+) more behind it$/, function (m) { return m[1] + ' و' + m[2] + ' أخرى خلفه'; }],
        [/^(.+) behind it$/, function (m) { return m[1] + ' خلفه'; }],
        [/^offline (.+)$/, function (m) { return 'متوقف منذ ' + dur(m[1]); }]
    ];
    // Device card: "SNMP is on (3 communities)." (Added at the end; none of the patterns above match it.)
    PATTERNS.push([/^SNMP is on \((\d+) communit(?:y|ies)\)\.$/, function (m) { return 'SNMP يعمل (' + m[1] + ' community).'; }]);

    // Speed check: progress line and the PPPoE status.
    PATTERNS.push([/^Checking (\d+) paths, about (\d+) seconds… (\d+) s$/, function (m) { return 'جارٍ فحص ' + m[1] + ' مسارات، حوالي ' + m[2] + ' ثانية… ' + m[3] + ' ث'; }]);
    PATTERNS.push([/^This computer is on PPPoE \((.+)\)$/, function (m) { return 'هذا الحاسوب على اتصال PPPoE (' + m[1] + ')'; }]);
    PATTERNS.push([/^All (\d+) paths measured\.(.*)$/, function (m) { return 'تم قياس كل المسارات (' + m[1] + ').' + m[2]; }]);
    PATTERNS.push([/^(\d+) of (\d+) paths measured\. Could not download: (.+)$/, function (m) { return 'تم قياس ' + m[1] + ' من ' + m[2] + ' مسارات. تعذّر تنزيل: ' + m[3]; }]);
    PATTERNS.push([/^No path could be measured(.*)\. Check that the PPPoE test account reaches the internet, then try again\.$/, function (m) { return 'تعذّر قياس أي مسار' + m[1] + '. تأكد أن حساب PPPoE للاختبار يصل إلى الإنترنت، ثم أعد المحاولة.'; }]);
    PATTERNS.push([/^What is added for about a minute \(RouterOS (.+)\)$/, function (m) { return 'ما يُضاف لمدة دقيقة تقريباً (RouterOS ' + m[1] + ')'; }]);

    var ATTRS = ['placeholder', 'aria-label', 'title'];
    var SKIP = { SCRIPT: 1, STYLE: 1, PRE: 1, TEXTAREA: 1, CODE: 1 };
    var lang = 'en';
    var observer = null;

    function exact(text) {
        if (Object.prototype.hasOwnProperty.call(AR, text)) return AR[text];
        for (var i = 0; i < PATTERNS.length; i++) {
            var m = PATTERNS[i][0].exec(text);
            if (m) return PATTERNS[i][1](m);
        }
        return null;
    }
    function lookup(text) {
        var t = exact(text);
        if (t !== null) return t;
        // Leading icon / bullet / arrow, and a trailing colon or dash.
        var m = /^([^A-Za-z0-9\u0600-\u06FF(]+)([\s\S]*?)(\s*[:—·-]?\s*)$/.exec(text);
        if (m && m[2] && m[2] !== text) {
            t = exact(m[2]);
            if (t !== null) return m[1] + t + m[3];
        }
        // "a · b · c": each part on its own; only when at least one part is known.
        if (text.indexOf(' · ') !== -1) {
            var hit = false;
            var out = text.split(' · ').map(function (p) {
                var core = p.trim().replace(/\s*·$/, '');
                var r = core ? exact(core) : null;
                if (r === null) return p;
                hit = true;
                return p.replace(core, r);
            });
            if (hit) return out.join(' · ');
        }
        return null;
    }

    function textNode(node) {
        var p = node.parentNode;
        if (!p || SKIP[p.nodeName] || (p.closest && p.closest('.mono, .brand, .net-tools-out, [data-no-i18n]'))) return;
        var raw = node.nodeValue;
        if (lang === 'ar') {
            if (node._tdAr === raw) return; // already translated by us
            var core = raw.trim();
            if (!core) return;
            var t = lookup(core);
            if (t === null) return;
            node._tdEn = raw;
            node._tdAr = raw.replace(core, t);
            node.nodeValue = node._tdAr;
        } else if (node._tdEn !== undefined && node._tdAr === raw) {
            node.nodeValue = node._tdEn;
            node._tdEn = node._tdAr = undefined;
        }
    }

    function element(el) {
        if (el.nodeType !== 1 || SKIP[el.nodeName]) return;
        ATTRS.forEach(function (a) {
            if (!el.hasAttribute(a)) return;
            var cur = el.getAttribute(a), store = '_tdEn_' + a;
            if (lang === 'ar') {
                var t = lookup(cur.trim());
                if (t !== null) { el[store] = cur; el.setAttribute(a, t); }
            } else if (el[store] !== undefined) { el.setAttribute(a, el[store]); el[store] = undefined; }
        });
    }

    function walk(root) {
        if (root.nodeType === 3) { textNode(root); return; }
        if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
        element(root);
        var w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, null);
        var n;
        while ((n = w.nextNode())) { if (n.nodeType === 3) textNode(n); else element(n); }
    }

    function apply(next) {
        lang = next === 'ar' ? 'ar' : 'en';
        if (!document.body) return;
        walk(document.body);
        if (lang === 'ar' && !observer) {
            observer = new MutationObserver(function (list) {
                list.forEach(function (m) {
                    if (m.type === 'characterData') textNode(m.target);
                    else if (m.type === 'attributes') element(m.target); // a placeholder or label the page changes after load
                    else Array.prototype.forEach.call(m.addedNodes, walk);
                });
            });
            observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        } else if (lang !== 'ar' && observer) { observer.disconnect(); observer = null; }
    }

    // Words a page added with TowerDesk.addArabic (app.js): never replace an entry already here.
    function merge(dict) {
        var added = false;
        Object.keys(dict || {}).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(AR, k)) { AR[k] = dict[k]; added = true; } });
        if (added && lang === 'ar' && document.body) walk(document.body);
    }
    merge(window.TowerDesk.arExtra);

    window.TowerDesk.i18n = { apply: apply, merge: merge, size: Object.keys(AR).length };
    apply(document.documentElement.lang);
})();
