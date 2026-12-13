// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Malay (`ms`).
class AppLocalizationsMs extends AppLocalizations {
  AppLocalizationsMs([String locale = 'ms']) : super(locale);

  @override
  String get appName => 'MakanKira';

  @override
  String get appTagline => 'Pesan bersama. Kira adil. Bayar mudah.';

  @override
  String get loginSubtitle =>
      'Aturkan majlis makan, kumpul pesanan, bahagikan bil dan minta bayaran.';

  @override
  String get continueWithGoogle => 'Teruskan dengan Google';

  @override
  String get signOut => 'Log keluar';

  @override
  String get termsOfService => 'Terma Perkhidmatan';

  @override
  String get privacyPolicy => 'Dasar Privasi';

  @override
  String loginAgreement(String terms, String privacy) {
    return 'Dengan meneruskan, anda bersetuju dengan $terms dan $privacy kami.';
  }

  @override
  String get loginError => 'Log masuk gagal. Sila cuba lagi.';

  @override
  String get language => 'Bahasa';

  @override
  String get languageEnglish => 'English';

  @override
  String get languageChinese => '中文';

  @override
  String get languageMalay => 'Bahasa Melayu';

  @override
  String get loading => 'Memuatkan…';

  @override
  String get errorTitle => 'Sesuatu tidak kena';

  @override
  String get retry => 'Cuba lagi';

  @override
  String get save => 'Simpan';

  @override
  String get cancel => 'Batal';

  @override
  String get delete => 'Padam';

  @override
  String get edit => 'Sunting';

  @override
  String get add => 'Tambah';

  @override
  String get create => 'Cipta';

  @override
  String get search => 'Cari';

  @override
  String get required => 'Wajib';

  @override
  String get comingSoon => 'Akan datang';

  @override
  String get mealSessions => 'Sesi Makan';

  @override
  String get newMeal => 'Majlis baru';

  @override
  String get searchMeals => 'Cari majlis';

  @override
  String get noMeals => 'Belum ada sesi makan. Cipta yang pertama.';

  @override
  String get filterAll => 'Semua';

  @override
  String get settings => 'Tetapan';

  @override
  String get profile => 'Profil';

  @override
  String get statusDraft => 'Draf';

  @override
  String get statusCollecting => 'Mengumpul pesanan';

  @override
  String get statusFinalized => 'Dimuktamadkan';

  @override
  String get statusBillEntered => 'Bil dimasukkan';

  @override
  String get statusClaimApplied => 'Tuntutan digunakan';

  @override
  String get statusPaymentRequested => 'Bayaran diminta';

  @override
  String get statusClosed => 'Selesai';

  @override
  String get mealSetup => 'Tetapan majlis';

  @override
  String get mealTitle => 'Tajuk majlis';

  @override
  String get mealType => 'Jenis makan';

  @override
  String get mealTypeBreakfast => 'Sarapan';

  @override
  String get mealTypeLunch => 'Makan tengah hari';

  @override
  String get mealTypeDinner => 'Makan malam';

  @override
  String get mealTypeSupper => 'Supper';

  @override
  String get mealTypeCustom => 'Tersuai';

  @override
  String get restaurantName => 'Nama restoran';

  @override
  String get menuUrl => 'URL menu';

  @override
  String get menuReference => 'Rujukan menu';

  @override
  String get menuReferenceHint =>
      'Tambah pautan menu dan/atau muat naik foto menu — berguna apabila restoran tiada menu dalam talian.';

  @override
  String get menuPhotos => 'Foto menu';

  @override
  String get addPhotos => 'Tambah foto';

  @override
  String get removePhotoConfirm => 'Buang foto ini?';

  @override
  String get photosUploadFailed =>
      'Sebahagian foto tidak dapat dimuat naik. Anda boleh tambah kemudian melalui Edit.';

  @override
  String get noMenuReference => 'Tiada pautan atau foto menu lagi.';

  @override
  String get mealDateTime => 'Tarikh & masa';

  @override
  String get seatDetails => 'Tempat duduk / meja';

  @override
  String get organizerName => 'Nama penganjur';

  @override
  String get organizerContact => 'Hubungan penganjur';

  @override
  String get farewellMeal => 'Majlis perpisahan';

  @override
  String get farewellMealHint =>
      'Tetamu kehormat menyertai dan memesan tetapi tidak membayar.';

  @override
  String get orderReminder => 'Peringatan pesanan';

  @override
  String get reminderTime => 'Ingatkan pada';

  @override
  String get reminderTimeRequired => 'Sila tetapkan tarikh & masa peringatan';

  @override
  String get reminderBeforeMeal =>
      'Peringatan mesti lebih awal daripada masa makan';

  @override
  String get reminderTimePast => 'Pilih tarikh & masa akan datang';

  @override
  String inSessionReminder(String meal) {
    return 'Masa untuk hantar atau sahkan pesanan untuk $meal.';
  }

  @override
  String get mealCreated => 'Majlis dicipta';

  @override
  String get mealDeleted => 'Majlis dipadam';

  @override
  String get deleteMealConfirm =>
      'Padam sesi makan ini? Tindakan ini tidak boleh dibatalkan.';

  @override
  String get markComplete => 'Tandakan selesai';

  @override
  String get markCompleteConfirm =>
      'Tandakan sesi makan ini sebagai selesai? Anda masih boleh melihatnya kemudian.';

  @override
  String get mealMarkedComplete => 'Sesi makan ditandakan selesai';

  @override
  String get restaurant => 'Restoran';

  @override
  String get seat => 'Tempat duduk';

  @override
  String get statusLabel => 'Status';

  @override
  String get paymentMethods => 'Kaedah bayaran';

  @override
  String get manage => 'Urus';

  @override
  String get noPaymentMethods => 'Belum ada kaedah penerimaan.';

  @override
  String get sectionMenu => 'Menu';

  @override
  String get sectionOrders => 'Pesanan';

  @override
  String get sectionReview => 'Semak pesanan';

  @override
  String get sectionBill => 'Bil & bayaran';

  @override
  String get sectionPaymentRequests => 'Permintaan bayaran';

  @override
  String get sectionPaymentSummary => 'Ringkasan bayaran';

  @override
  String get notSet => 'Tidak ditetapkan';

  @override
  String get menuManager => 'Menu';

  @override
  String get addItem => 'Tambah item';

  @override
  String get editItem => 'Sunting item';

  @override
  String get itemName => 'Nama item';

  @override
  String get itemCategory => 'Kategori';

  @override
  String get itemDescription => 'Penerangan';

  @override
  String get estimatedPrice => 'Anggaran harga (RM)';

  @override
  String get actualPrice => 'Harga sebenar (RM)';

  @override
  String get available => 'Ada';

  @override
  String get noMenuItems => 'Belum ada item. Tambah yang pertama.';

  @override
  String get deleteItemConfirm => 'Padam item ini?';

  @override
  String get saved => 'Disimpan';

  @override
  String get addOrder => 'Tambah pesanan';

  @override
  String get participantName => 'Nama';

  @override
  String get mobileNumber => 'Nombor telefon';

  @override
  String get searchCountry => 'Cari negara';

  @override
  String get noCountryMatch => 'Tiada negara sepadan';

  @override
  String get addMobilePrompt =>
      'Tambah nombor telefon anda supaya penganjur boleh menghubungi anda.';

  @override
  String get addMobileCta => 'Tambah nombor';

  @override
  String get role => 'Peranan';

  @override
  String get rolePaying => 'Membayar';

  @override
  String get roleHonoree => 'Tetamu perpisahan';

  @override
  String get myOrder => 'Ini pesanan saya';

  @override
  String get quantity => 'Kuantiti';

  @override
  String get remarks => 'Catatan';

  @override
  String get noOrders => 'Belum ada pesanan.';

  @override
  String get selectItems => 'Pilih sekurang-kurangnya satu item.';

  @override
  String get addNewMenuItem => 'Tambah item baharu';

  @override
  String get addNewItemHint =>
      'Tiada dalam senarai? Tambah di sini — penganjur akan sahkan harga kemudian.';

  @override
  String get viewList => 'Pesanan';

  @override
  String get viewByItem => 'Ikut item';

  @override
  String get viewByPerson => 'Ikut orang';

  @override
  String get finalize => 'Muktamadkan';

  @override
  String get finalizeConfirm =>
      'Kunci dan muktamadkan pesanan? Item tidak boleh disunting lagi.';

  @override
  String get orderSaved => 'Pesanan ditambah';

  @override
  String get totalQuantity => 'Jumlah';

  @override
  String get deleteOrderConfirm => 'Padam pesanan ini?';

  @override
  String get ordersLocked => 'Pesanan dikunci selepas sesi dimuktamadkan.';

  @override
  String get calcMode => 'Kaedah pengiraan';

  @override
  String get modeItemBased => 'Ikut item';

  @override
  String get modeEqualSplit => 'Bahagi sama rata';

  @override
  String get modeFarewell => 'Perpisahan';

  @override
  String get tax => 'Cukai (RM)';

  @override
  String get serviceCharge => 'Caj perkhidmatan (RM)';

  @override
  String get discount => 'Diskaun (RM)';

  @override
  String get finalBill => 'Bil akhir (RM)';

  @override
  String get companyClaim => 'Tuntutan syarikat';

  @override
  String get claimNone => 'Tiada';

  @override
  String get claimFixed => 'Tetap (RM)';

  @override
  String get claimPercent => 'Peratus (%)';

  @override
  String get claimValue => 'Nilai';

  @override
  String get calculate => 'Kira';

  @override
  String get results => 'Keputusan';

  @override
  String get subtotal => 'Subjumlah';

  @override
  String get totalDue => 'Jumlah perlu bayar';

  @override
  String get calculatedTotal => 'Jumlah dikira';

  @override
  String get mismatch => 'Beza';

  @override
  String get billMismatchWarning => 'Jumlah dikira berbeza daripada bil akhir.';

  @override
  String get noResults => 'Tekan Kira untuk lihat jumlah setiap orang.';

  @override
  String get farewellShareLabel => 'Bahagian perpisahan';

  @override
  String get copyMessage => 'Salin';

  @override
  String get copyAll => 'Salin semua';

  @override
  String get openWhatsApp => 'WhatsApp';

  @override
  String get markPaid => 'Tanda dibayar';

  @override
  String get markPending => 'Tanda belum bayar';

  @override
  String get paid => 'Dibayar';

  @override
  String get pending => 'Belum bayar';

  @override
  String get copied => 'Disalin ke papan keratan';

  @override
  String get noPaymentRequests => 'Kira dahulu untuk jana permintaan bayaran.';

  @override
  String get payableToOrganizer => 'Perlu dibayar kepada penganjur';

  @override
  String get paymentSummaryHint =>
      'Jumlah setiap orang perlu bayar kepada penganjur.';

  @override
  String get paymentSummaryEmpty =>
      'Masukkan bil dan tekan Kira untuk melihat butiran bayaran penuh.';

  @override
  String get howToPay => 'Cara bayar kepada penganjur';

  @override
  String get whatYouOwe => 'Apa anda perlu bayar';

  @override
  String get paymentPending =>
      'Jumlah anda akan dipaparkan di sini setelah penganjur memuktamadkan bil.';

  @override
  String get honoreeNoPay => 'Anda tetamu kehormat — tiada apa untuk dibayar.';

  @override
  String get displayName => 'Nama paparan';

  @override
  String get email => 'E-mel';

  @override
  String get paymentDefaults => 'Kaedah bayaran lalai';

  @override
  String get notifications => 'Pemberitahuan';

  @override
  String get darkMode => 'Mod gelap';

  @override
  String get addPaymentMethod => 'Tambah kaedah';

  @override
  String get methodType => 'Jenis';

  @override
  String get methodBank => 'Akaun bank';

  @override
  String get methodDuitNowId => 'DuitNow ID';

  @override
  String get methodDuitNowQr => 'DuitNow QR';

  @override
  String get methodCustom => 'Tersuai';

  @override
  String get bankName => 'Bank';

  @override
  String get accountName => 'Nama akaun';

  @override
  String get accountNumber => 'Nombor akaun';

  @override
  String get duitNowIdLabel => 'DuitNow ID';

  @override
  String get instructions => 'Arahan';

  @override
  String get setDefault => 'Jadikan lalai';

  @override
  String get defaultLabel => 'Lalai';

  @override
  String get noSavedMethods => 'Belum ada kaedah disimpan.';

  @override
  String get profileSaved => 'Profil disimpan';

  @override
  String get enableWebPush => 'Dayakan pemberitahuan pada peranti ini';

  @override
  String get webPushEnabled => 'Pemberitahuan didayakan pada peranti ini';

  @override
  String get webPushFailed => 'Tidak dapat mendayakan pemberitahuan di sini.';

  @override
  String get emailReminderNote =>
      'Peringatan pesanan boleh dihantar ke e-mel log masuk anda apabila penghantaran e-mel dikonfigurasi.';

  @override
  String get webPushNote =>
      'Web Push berfungsi pada pelayar Android dan desktop yang disokong. Pada iPhone atau iPad (iOS/iPadOS 16.4 ke atas), buka MakanKira dalam Safari, ketik Kongsi > Tambah ke Skrin Utama, kemudian buka dari Skrin Utama untuk mendayakan pemberitahuan.';

  @override
  String get exportExcel => 'Eksport Excel';

  @override
  String get exportCsv => 'Eksport CSV';

  @override
  String get inviteInvalid =>
      'Pautan jemputan ini tidak sah atau telah dibatalkan.';

  @override
  String get leaveMeal => 'Tinggalkan majlis';

  @override
  String get leaveMealConfirm =>
      'Buang majlis ini daripada senarai anda? Pesanan anda dikekalkan untuk penganjur.';

  @override
  String get withdrawOrder => 'Tarik balik';

  @override
  String get yourOrder => 'Pesanan anda';

  @override
  String get everyonesOrders => 'Pesanan semua orang';

  @override
  String get addYourOrder => 'Tambah pesanan anda';

  @override
  String get ordersClosed => 'Pesanan untuk majlis ini telah ditutup.';

  @override
  String get roleOrganizer => 'Penganjur';

  @override
  String get roleParticipant => 'Peserta';

  @override
  String get shareLink => 'Kongsi pautan jemputan';

  @override
  String get shareLinkHint =>
      'Sesiapa yang ada pautan ini boleh log masuk dan menambah pesanan semasa pesanan dibuka.';

  @override
  String get copyLink => 'Salin pautan';

  @override
  String get rotateLink => 'Set semula pautan';

  @override
  String get shareLinkMessage => 'Sertai pesanan majlis kami di MakanKira:';

  @override
  String get linkRotated =>
      'Pautan jemputan ditetapkan semula — pautan lama tidak lagi berfungsi.';

  @override
  String get storageFullTitle => 'Storan penuh';

  @override
  String get storageFullBody =>
      'Storan aplikasi penuh, jadi perubahan anda tidak dapat disimpan. Sila padam sesi makan atau sejarah lama untuk membebaskan ruang, kemudian cuba lagi.';
}
