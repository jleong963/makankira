import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_ms.dart';
import 'app_localizations_zh.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('ms'),
    Locale('zh'),
  ];

  /// No description provided for @appName.
  ///
  /// In en, this message translates to:
  /// **'MakanKira'**
  String get appName;

  /// No description provided for @appTagline.
  ///
  /// In en, this message translates to:
  /// **'Order together. Kira fairly. Pay easily.'**
  String get appTagline;

  /// No description provided for @loginSubtitle.
  ///
  /// In en, this message translates to:
  /// **'Organize a shared meal, collect orders, split the bill, and request payment.'**
  String get loginSubtitle;

  /// No description provided for @continueWithGoogle.
  ///
  /// In en, this message translates to:
  /// **'Continue with Google'**
  String get continueWithGoogle;

  /// No description provided for @signOut.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get signOut;

  /// No description provided for @termsOfService.
  ///
  /// In en, this message translates to:
  /// **'Terms of Service'**
  String get termsOfService;

  /// No description provided for @privacyPolicy.
  ///
  /// In en, this message translates to:
  /// **'Privacy Policy'**
  String get privacyPolicy;

  /// Sign-in consent line; {terms} and {privacy} are replaced with the tappable document titles.
  ///
  /// In en, this message translates to:
  /// **'By continuing, you agree to our {terms} and {privacy}.'**
  String loginAgreement(String terms, String privacy);

  /// No description provided for @loginError.
  ///
  /// In en, this message translates to:
  /// **'Sign-in failed. Please try again.'**
  String get loginError;

  /// No description provided for @language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get language;

  /// No description provided for @languageEnglish.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get languageEnglish;

  /// No description provided for @languageChinese.
  ///
  /// In en, this message translates to:
  /// **'中文'**
  String get languageChinese;

  /// No description provided for @languageMalay.
  ///
  /// In en, this message translates to:
  /// **'Bahasa Melayu'**
  String get languageMalay;

  /// No description provided for @loading.
  ///
  /// In en, this message translates to:
  /// **'Loading…'**
  String get loading;

  /// No description provided for @errorTitle.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong'**
  String get errorTitle;

  /// No description provided for @retry.
  ///
  /// In en, this message translates to:
  /// **'Retry'**
  String get retry;

  /// No description provided for @save.
  ///
  /// In en, this message translates to:
  /// **'Save'**
  String get save;

  /// No description provided for @cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get cancel;

  /// No description provided for @delete.
  ///
  /// In en, this message translates to:
  /// **'Delete'**
  String get delete;

  /// No description provided for @edit.
  ///
  /// In en, this message translates to:
  /// **'Edit'**
  String get edit;

  /// No description provided for @add.
  ///
  /// In en, this message translates to:
  /// **'Add'**
  String get add;

  /// No description provided for @create.
  ///
  /// In en, this message translates to:
  /// **'Create'**
  String get create;

  /// No description provided for @search.
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get search;

  /// No description provided for @required.
  ///
  /// In en, this message translates to:
  /// **'Required'**
  String get required;

  /// No description provided for @comingSoon.
  ///
  /// In en, this message translates to:
  /// **'Coming soon'**
  String get comingSoon;

  /// No description provided for @mealSessions.
  ///
  /// In en, this message translates to:
  /// **'Meal Sessions'**
  String get mealSessions;

  /// No description provided for @newMeal.
  ///
  /// In en, this message translates to:
  /// **'New meal'**
  String get newMeal;

  /// No description provided for @searchMeals.
  ///
  /// In en, this message translates to:
  /// **'Search meals'**
  String get searchMeals;

  /// No description provided for @noMeals.
  ///
  /// In en, this message translates to:
  /// **'No meal sessions yet. Create your first one.'**
  String get noMeals;

  /// No description provided for @filterAll.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get filterAll;

  /// No description provided for @settings.
  ///
  /// In en, this message translates to:
  /// **'Settings'**
  String get settings;

  /// No description provided for @profile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get profile;

  /// No description provided for @statusDraft.
  ///
  /// In en, this message translates to:
  /// **'Draft'**
  String get statusDraft;

  /// No description provided for @statusCollecting.
  ///
  /// In en, this message translates to:
  /// **'Collecting orders'**
  String get statusCollecting;

  /// No description provided for @statusFinalized.
  ///
  /// In en, this message translates to:
  /// **'Finalized'**
  String get statusFinalized;

  /// No description provided for @statusBillEntered.
  ///
  /// In en, this message translates to:
  /// **'Bill entered'**
  String get statusBillEntered;

  /// No description provided for @statusClaimApplied.
  ///
  /// In en, this message translates to:
  /// **'Claim applied'**
  String get statusClaimApplied;

  /// No description provided for @statusPaymentRequested.
  ///
  /// In en, this message translates to:
  /// **'Payment requested'**
  String get statusPaymentRequested;

  /// No description provided for @statusClosed.
  ///
  /// In en, this message translates to:
  /// **'Completed'**
  String get statusClosed;

  /// No description provided for @mealSetup.
  ///
  /// In en, this message translates to:
  /// **'Meal setup'**
  String get mealSetup;

  /// No description provided for @mealTitle.
  ///
  /// In en, this message translates to:
  /// **'Meal title'**
  String get mealTitle;

  /// No description provided for @mealType.
  ///
  /// In en, this message translates to:
  /// **'Meal type'**
  String get mealType;

  /// No description provided for @mealTypeBreakfast.
  ///
  /// In en, this message translates to:
  /// **'Breakfast'**
  String get mealTypeBreakfast;

  /// No description provided for @mealTypeLunch.
  ///
  /// In en, this message translates to:
  /// **'Lunch'**
  String get mealTypeLunch;

  /// No description provided for @mealTypeDinner.
  ///
  /// In en, this message translates to:
  /// **'Dinner'**
  String get mealTypeDinner;

  /// No description provided for @mealTypeSupper.
  ///
  /// In en, this message translates to:
  /// **'Supper'**
  String get mealTypeSupper;

  /// No description provided for @mealTypeCustom.
  ///
  /// In en, this message translates to:
  /// **'Custom'**
  String get mealTypeCustom;

  /// No description provided for @restaurantName.
  ///
  /// In en, this message translates to:
  /// **'Restaurant name'**
  String get restaurantName;

  /// No description provided for @menuUrl.
  ///
  /// In en, this message translates to:
  /// **'Menu URL'**
  String get menuUrl;

  /// No description provided for @menuReference.
  ///
  /// In en, this message translates to:
  /// **'Menu reference'**
  String get menuReference;

  /// No description provided for @menuReferenceHint.
  ///
  /// In en, this message translates to:
  /// **'Add a menu link and/or upload photos of the menu — handy when the restaurant has no online menu.'**
  String get menuReferenceHint;

  /// No description provided for @menuPhotos.
  ///
  /// In en, this message translates to:
  /// **'Menu photos'**
  String get menuPhotos;

  /// No description provided for @addPhotos.
  ///
  /// In en, this message translates to:
  /// **'Add photos'**
  String get addPhotos;

  /// No description provided for @removePhotoConfirm.
  ///
  /// In en, this message translates to:
  /// **'Remove this photo?'**
  String get removePhotoConfirm;

  /// No description provided for @photosUploadFailed.
  ///
  /// In en, this message translates to:
  /// **'Some photos couldn\'t be uploaded. You can add them later from Edit.'**
  String get photosUploadFailed;

  /// No description provided for @noMenuReference.
  ///
  /// In en, this message translates to:
  /// **'No menu link or photos yet.'**
  String get noMenuReference;

  /// No description provided for @mealDateTime.
  ///
  /// In en, this message translates to:
  /// **'Date & time'**
  String get mealDateTime;

  /// No description provided for @seatDetails.
  ///
  /// In en, this message translates to:
  /// **'Seat / table details'**
  String get seatDetails;

  /// No description provided for @organizerName.
  ///
  /// In en, this message translates to:
  /// **'Organizer name'**
  String get organizerName;

  /// No description provided for @organizerContact.
  ///
  /// In en, this message translates to:
  /// **'Organizer contact'**
  String get organizerContact;

  /// No description provided for @farewellMeal.
  ///
  /// In en, this message translates to:
  /// **'Farewell meal'**
  String get farewellMeal;

  /// No description provided for @farewellMealHint.
  ///
  /// In en, this message translates to:
  /// **'Honorees join and order but don\'t pay.'**
  String get farewellMealHint;

  /// No description provided for @orderReminder.
  ///
  /// In en, this message translates to:
  /// **'Order reminder'**
  String get orderReminder;

  /// No description provided for @reminderTime.
  ///
  /// In en, this message translates to:
  /// **'Remind at'**
  String get reminderTime;

  /// No description provided for @reminderTimeRequired.
  ///
  /// In en, this message translates to:
  /// **'Please set a reminder date & time'**
  String get reminderTimeRequired;

  /// No description provided for @reminderBeforeMeal.
  ///
  /// In en, this message translates to:
  /// **'Reminder must be earlier than the meal time'**
  String get reminderBeforeMeal;

  /// No description provided for @reminderTimePast.
  ///
  /// In en, this message translates to:
  /// **'Choose a future date & time'**
  String get reminderTimePast;

  /// In-app banner shown to the organizer at the reminder time while the app is open.
  ///
  /// In en, this message translates to:
  /// **'Time to submit or confirm orders for {meal}.'**
  String inSessionReminder(String meal);

  /// No description provided for @mealCreated.
  ///
  /// In en, this message translates to:
  /// **'Meal created'**
  String get mealCreated;

  /// No description provided for @mealDeleted.
  ///
  /// In en, this message translates to:
  /// **'Meal deleted'**
  String get mealDeleted;

  /// No description provided for @deleteMealConfirm.
  ///
  /// In en, this message translates to:
  /// **'Delete this meal session? This cannot be undone.'**
  String get deleteMealConfirm;

  /// No description provided for @markComplete.
  ///
  /// In en, this message translates to:
  /// **'Mark as complete'**
  String get markComplete;

  /// No description provided for @markCompleteConfirm.
  ///
  /// In en, this message translates to:
  /// **'Mark this meal session as complete? You can still view it afterwards.'**
  String get markCompleteConfirm;

  /// No description provided for @mealMarkedComplete.
  ///
  /// In en, this message translates to:
  /// **'Meal marked as complete'**
  String get mealMarkedComplete;

  /// No description provided for @restaurant.
  ///
  /// In en, this message translates to:
  /// **'Restaurant'**
  String get restaurant;

  /// No description provided for @seat.
  ///
  /// In en, this message translates to:
  /// **'Seat'**
  String get seat;

  /// No description provided for @statusLabel.
  ///
  /// In en, this message translates to:
  /// **'Status'**
  String get statusLabel;

  /// No description provided for @paymentMethods.
  ///
  /// In en, this message translates to:
  /// **'Payment methods'**
  String get paymentMethods;

  /// No description provided for @manage.
  ///
  /// In en, this message translates to:
  /// **'Manage'**
  String get manage;

  /// No description provided for @noPaymentMethods.
  ///
  /// In en, this message translates to:
  /// **'No receiving methods yet.'**
  String get noPaymentMethods;

  /// No description provided for @sectionMenu.
  ///
  /// In en, this message translates to:
  /// **'Menu'**
  String get sectionMenu;

  /// No description provided for @sectionOrders.
  ///
  /// In en, this message translates to:
  /// **'Orders'**
  String get sectionOrders;

  /// No description provided for @sectionReview.
  ///
  /// In en, this message translates to:
  /// **'Review order'**
  String get sectionReview;

  /// No description provided for @sectionBill.
  ///
  /// In en, this message translates to:
  /// **'Bill & payment'**
  String get sectionBill;

  /// No description provided for @sectionPaymentRequests.
  ///
  /// In en, this message translates to:
  /// **'Payment requests'**
  String get sectionPaymentRequests;

  /// No description provided for @sectionPaymentSummary.
  ///
  /// In en, this message translates to:
  /// **'Payment summary'**
  String get sectionPaymentSummary;

  /// No description provided for @notSet.
  ///
  /// In en, this message translates to:
  /// **'Not set'**
  String get notSet;

  /// No description provided for @menuManager.
  ///
  /// In en, this message translates to:
  /// **'Menu'**
  String get menuManager;

  /// No description provided for @addItem.
  ///
  /// In en, this message translates to:
  /// **'Add item'**
  String get addItem;

  /// No description provided for @editItem.
  ///
  /// In en, this message translates to:
  /// **'Edit item'**
  String get editItem;

  /// No description provided for @itemName.
  ///
  /// In en, this message translates to:
  /// **'Item name'**
  String get itemName;

  /// No description provided for @itemCategory.
  ///
  /// In en, this message translates to:
  /// **'Category'**
  String get itemCategory;

  /// No description provided for @itemDescription.
  ///
  /// In en, this message translates to:
  /// **'Description'**
  String get itemDescription;

  /// No description provided for @estimatedPrice.
  ///
  /// In en, this message translates to:
  /// **'Estimated price (RM)'**
  String get estimatedPrice;

  /// No description provided for @actualPrice.
  ///
  /// In en, this message translates to:
  /// **'Actual price (RM)'**
  String get actualPrice;

  /// No description provided for @available.
  ///
  /// In en, this message translates to:
  /// **'Available'**
  String get available;

  /// No description provided for @noMenuItems.
  ///
  /// In en, this message translates to:
  /// **'No items yet. Add the first one.'**
  String get noMenuItems;

  /// No description provided for @deleteItemConfirm.
  ///
  /// In en, this message translates to:
  /// **'Delete this item?'**
  String get deleteItemConfirm;

  /// No description provided for @saved.
  ///
  /// In en, this message translates to:
  /// **'Saved'**
  String get saved;

  /// No description provided for @addOrder.
  ///
  /// In en, this message translates to:
  /// **'Add order'**
  String get addOrder;

  /// No description provided for @participantName.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get participantName;

  /// No description provided for @mobileNumber.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get mobileNumber;

  /// No description provided for @searchCountry.
  ///
  /// In en, this message translates to:
  /// **'Search country'**
  String get searchCountry;

  /// No description provided for @noCountryMatch.
  ///
  /// In en, this message translates to:
  /// **'No matching country'**
  String get noCountryMatch;

  /// No description provided for @addMobilePrompt.
  ///
  /// In en, this message translates to:
  /// **'Add your mobile number so organizers can reach you.'**
  String get addMobilePrompt;

  /// No description provided for @addMobileCta.
  ///
  /// In en, this message translates to:
  /// **'Add number'**
  String get addMobileCta;

  /// No description provided for @role.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get role;

  /// No description provided for @rolePaying.
  ///
  /// In en, this message translates to:
  /// **'Paying'**
  String get rolePaying;

  /// No description provided for @roleHonoree.
  ///
  /// In en, this message translates to:
  /// **'Farewell honoree'**
  String get roleHonoree;

  /// No description provided for @myOrder.
  ///
  /// In en, this message translates to:
  /// **'This is my order'**
  String get myOrder;

  /// No description provided for @quantity.
  ///
  /// In en, this message translates to:
  /// **'Qty'**
  String get quantity;

  /// No description provided for @remarks.
  ///
  /// In en, this message translates to:
  /// **'Remarks'**
  String get remarks;

  /// No description provided for @noOrders.
  ///
  /// In en, this message translates to:
  /// **'No orders yet.'**
  String get noOrders;

  /// No description provided for @selectItems.
  ///
  /// In en, this message translates to:
  /// **'Select at least one item.'**
  String get selectItems;

  /// No description provided for @addNewMenuItem.
  ///
  /// In en, this message translates to:
  /// **'Add new item'**
  String get addNewMenuItem;

  /// No description provided for @addNewItemHint.
  ///
  /// In en, this message translates to:
  /// **'Not on the list? Add it here — the organizer confirms the price later.'**
  String get addNewItemHint;

  /// No description provided for @viewList.
  ///
  /// In en, this message translates to:
  /// **'Orders'**
  String get viewList;

  /// No description provided for @viewByItem.
  ///
  /// In en, this message translates to:
  /// **'By item'**
  String get viewByItem;

  /// No description provided for @viewByPerson.
  ///
  /// In en, this message translates to:
  /// **'By person'**
  String get viewByPerson;

  /// No description provided for @finalize.
  ///
  /// In en, this message translates to:
  /// **'Finalize'**
  String get finalize;

  /// No description provided for @finalizeConfirm.
  ///
  /// In en, this message translates to:
  /// **'Lock orders and finalize? Items can no longer be edited.'**
  String get finalizeConfirm;

  /// No description provided for @orderSaved.
  ///
  /// In en, this message translates to:
  /// **'Order added'**
  String get orderSaved;

  /// No description provided for @totalQuantity.
  ///
  /// In en, this message translates to:
  /// **'Total'**
  String get totalQuantity;

  /// No description provided for @deleteOrderConfirm.
  ///
  /// In en, this message translates to:
  /// **'Delete this order?'**
  String get deleteOrderConfirm;

  /// No description provided for @ordersLocked.
  ///
  /// In en, this message translates to:
  /// **'Orders are locked after the session is finalized.'**
  String get ordersLocked;

  /// No description provided for @calcMode.
  ///
  /// In en, this message translates to:
  /// **'Calculation mode'**
  String get calcMode;

  /// No description provided for @modeItemBased.
  ///
  /// In en, this message translates to:
  /// **'Item-based'**
  String get modeItemBased;

  /// No description provided for @modeEqualSplit.
  ///
  /// In en, this message translates to:
  /// **'Equal split'**
  String get modeEqualSplit;

  /// No description provided for @modeFarewell.
  ///
  /// In en, this message translates to:
  /// **'Farewell'**
  String get modeFarewell;

  /// No description provided for @tax.
  ///
  /// In en, this message translates to:
  /// **'Tax (RM)'**
  String get tax;

  /// No description provided for @serviceCharge.
  ///
  /// In en, this message translates to:
  /// **'Service charge (RM)'**
  String get serviceCharge;

  /// No description provided for @discount.
  ///
  /// In en, this message translates to:
  /// **'Discount (RM)'**
  String get discount;

  /// No description provided for @finalBill.
  ///
  /// In en, this message translates to:
  /// **'Final bill (RM)'**
  String get finalBill;

  /// No description provided for @companyClaim.
  ///
  /// In en, this message translates to:
  /// **'Company claim'**
  String get companyClaim;

  /// No description provided for @claimNone.
  ///
  /// In en, this message translates to:
  /// **'None'**
  String get claimNone;

  /// No description provided for @claimFixed.
  ///
  /// In en, this message translates to:
  /// **'Fixed (RM)'**
  String get claimFixed;

  /// No description provided for @claimPercent.
  ///
  /// In en, this message translates to:
  /// **'Percentage (%)'**
  String get claimPercent;

  /// No description provided for @claimValue.
  ///
  /// In en, this message translates to:
  /// **'Value'**
  String get claimValue;

  /// No description provided for @calculate.
  ///
  /// In en, this message translates to:
  /// **'Calculate'**
  String get calculate;

  /// No description provided for @results.
  ///
  /// In en, this message translates to:
  /// **'Results'**
  String get results;

  /// No description provided for @subtotal.
  ///
  /// In en, this message translates to:
  /// **'Subtotal'**
  String get subtotal;

  /// No description provided for @totalDue.
  ///
  /// In en, this message translates to:
  /// **'Total due'**
  String get totalDue;

  /// No description provided for @calculatedTotal.
  ///
  /// In en, this message translates to:
  /// **'Calculated total'**
  String get calculatedTotal;

  /// No description provided for @mismatch.
  ///
  /// In en, this message translates to:
  /// **'Mismatch'**
  String get mismatch;

  /// No description provided for @billMismatchWarning.
  ///
  /// In en, this message translates to:
  /// **'Calculated total differs from the final bill.'**
  String get billMismatchWarning;

  /// No description provided for @noResults.
  ///
  /// In en, this message translates to:
  /// **'Run Calculate to see each person\'s amount.'**
  String get noResults;

  /// No description provided for @farewellShareLabel.
  ///
  /// In en, this message translates to:
  /// **'Farewell share'**
  String get farewellShareLabel;

  /// No description provided for @copyMessage.
  ///
  /// In en, this message translates to:
  /// **'Copy'**
  String get copyMessage;

  /// No description provided for @copyAll.
  ///
  /// In en, this message translates to:
  /// **'Copy all'**
  String get copyAll;

  /// No description provided for @openWhatsApp.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp'**
  String get openWhatsApp;

  /// No description provided for @markPaid.
  ///
  /// In en, this message translates to:
  /// **'Mark paid'**
  String get markPaid;

  /// No description provided for @markPending.
  ///
  /// In en, this message translates to:
  /// **'Mark pending'**
  String get markPending;

  /// No description provided for @paid.
  ///
  /// In en, this message translates to:
  /// **'Paid'**
  String get paid;

  /// No description provided for @pending.
  ///
  /// In en, this message translates to:
  /// **'Pending'**
  String get pending;

  /// No description provided for @copied.
  ///
  /// In en, this message translates to:
  /// **'Copied to clipboard'**
  String get copied;

  /// No description provided for @noPaymentRequests.
  ///
  /// In en, this message translates to:
  /// **'Calculate first to generate payment requests.'**
  String get noPaymentRequests;

  /// No description provided for @payableToOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Payable to organizer'**
  String get payableToOrganizer;

  /// No description provided for @paymentSummaryHint.
  ///
  /// In en, this message translates to:
  /// **'What each person pays the organizer.'**
  String get paymentSummaryHint;

  /// No description provided for @paymentSummaryEmpty.
  ///
  /// In en, this message translates to:
  /// **'Enter the bill and run Calculate to see the full payment details.'**
  String get paymentSummaryEmpty;

  /// No description provided for @howToPay.
  ///
  /// In en, this message translates to:
  /// **'How to pay the organizer'**
  String get howToPay;

  /// No description provided for @whatYouOwe.
  ///
  /// In en, this message translates to:
  /// **'What you owe'**
  String get whatYouOwe;

  /// No description provided for @paymentPending.
  ///
  /// In en, this message translates to:
  /// **'Your amount will appear here once the organizer finalizes the bill.'**
  String get paymentPending;

  /// No description provided for @honoreeNoPay.
  ///
  /// In en, this message translates to:
  /// **'You\'re the guest of honour — nothing to pay.'**
  String get honoreeNoPay;

  /// No description provided for @displayName.
  ///
  /// In en, this message translates to:
  /// **'Display name'**
  String get displayName;

  /// No description provided for @email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get email;

  /// No description provided for @paymentDefaults.
  ///
  /// In en, this message translates to:
  /// **'Payment defaults'**
  String get paymentDefaults;

  /// No description provided for @notifications.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notifications;

  /// No description provided for @darkMode.
  ///
  /// In en, this message translates to:
  /// **'Dark mode'**
  String get darkMode;

  /// No description provided for @addPaymentMethod.
  ///
  /// In en, this message translates to:
  /// **'Add method'**
  String get addPaymentMethod;

  /// No description provided for @methodType.
  ///
  /// In en, this message translates to:
  /// **'Type'**
  String get methodType;

  /// No description provided for @methodBank.
  ///
  /// In en, this message translates to:
  /// **'Bank account'**
  String get methodBank;

  /// No description provided for @methodDuitNowId.
  ///
  /// In en, this message translates to:
  /// **'DuitNow ID'**
  String get methodDuitNowId;

  /// No description provided for @methodDuitNowQr.
  ///
  /// In en, this message translates to:
  /// **'DuitNow QR'**
  String get methodDuitNowQr;

  /// No description provided for @methodCustom.
  ///
  /// In en, this message translates to:
  /// **'Custom'**
  String get methodCustom;

  /// No description provided for @bankName.
  ///
  /// In en, this message translates to:
  /// **'Bank'**
  String get bankName;

  /// No description provided for @accountName.
  ///
  /// In en, this message translates to:
  /// **'Account name'**
  String get accountName;

  /// No description provided for @accountNumber.
  ///
  /// In en, this message translates to:
  /// **'Account number'**
  String get accountNumber;

  /// No description provided for @duitNowIdLabel.
  ///
  /// In en, this message translates to:
  /// **'DuitNow ID'**
  String get duitNowIdLabel;

  /// No description provided for @instructions.
  ///
  /// In en, this message translates to:
  /// **'Instructions'**
  String get instructions;

  /// No description provided for @setDefault.
  ///
  /// In en, this message translates to:
  /// **'Set as default'**
  String get setDefault;

  /// No description provided for @defaultLabel.
  ///
  /// In en, this message translates to:
  /// **'Default'**
  String get defaultLabel;

  /// No description provided for @noSavedMethods.
  ///
  /// In en, this message translates to:
  /// **'No saved methods yet.'**
  String get noSavedMethods;

  /// No description provided for @profileSaved.
  ///
  /// In en, this message translates to:
  /// **'Profile saved'**
  String get profileSaved;

  /// No description provided for @enableWebPush.
  ///
  /// In en, this message translates to:
  /// **'Enable notifications on this device'**
  String get enableWebPush;

  /// No description provided for @webPushEnabled.
  ///
  /// In en, this message translates to:
  /// **'Notifications enabled on this device'**
  String get webPushEnabled;

  /// No description provided for @webPushFailed.
  ///
  /// In en, this message translates to:
  /// **'Couldn\'t enable notifications here.'**
  String get webPushFailed;

  /// No description provided for @emailReminderNote.
  ///
  /// In en, this message translates to:
  /// **'Email reminders can be sent to your sign-in email when email delivery is configured.'**
  String get emailReminderNote;

  /// No description provided for @webPushNote.
  ///
  /// In en, this message translates to:
  /// **'Web Push works in supported Android and desktop browsers. On iPhone or iPad (iOS/iPadOS 16.4+), open MakanKira in Safari, tap Share > Add to Home Screen, then open it from the Home Screen to enable notifications.'**
  String get webPushNote;

  /// No description provided for @exportExcel.
  ///
  /// In en, this message translates to:
  /// **'Export Excel'**
  String get exportExcel;

  /// No description provided for @exportCsv.
  ///
  /// In en, this message translates to:
  /// **'Export CSV'**
  String get exportCsv;

  /// No description provided for @inviteInvalid.
  ///
  /// In en, this message translates to:
  /// **'This invite link is not valid or has been revoked.'**
  String get inviteInvalid;

  /// No description provided for @leaveMeal.
  ///
  /// In en, this message translates to:
  /// **'Leave meal'**
  String get leaveMeal;

  /// No description provided for @leaveMealConfirm.
  ///
  /// In en, this message translates to:
  /// **'Remove this meal from your list? Your order is kept for the organizer.'**
  String get leaveMealConfirm;

  /// No description provided for @withdrawOrder.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get withdrawOrder;

  /// No description provided for @yourOrder.
  ///
  /// In en, this message translates to:
  /// **'Your order'**
  String get yourOrder;

  /// No description provided for @everyonesOrders.
  ///
  /// In en, this message translates to:
  /// **'Everyone\'s orders'**
  String get everyonesOrders;

  /// No description provided for @addYourOrder.
  ///
  /// In en, this message translates to:
  /// **'Add your order'**
  String get addYourOrder;

  /// No description provided for @ordersClosed.
  ///
  /// In en, this message translates to:
  /// **'Ordering is closed for this meal.'**
  String get ordersClosed;

  /// No description provided for @roleOrganizer.
  ///
  /// In en, this message translates to:
  /// **'Organizer'**
  String get roleOrganizer;

  /// No description provided for @roleParticipant.
  ///
  /// In en, this message translates to:
  /// **'Participant'**
  String get roleParticipant;

  /// No description provided for @shareLink.
  ///
  /// In en, this message translates to:
  /// **'Share invite link'**
  String get shareLink;

  /// No description provided for @shareLinkHint.
  ///
  /// In en, this message translates to:
  /// **'Anyone with this link can sign in and add their order while ordering is open.'**
  String get shareLinkHint;

  /// No description provided for @copyLink.
  ///
  /// In en, this message translates to:
  /// **'Copy link'**
  String get copyLink;

  /// No description provided for @rotateLink.
  ///
  /// In en, this message translates to:
  /// **'Reset link'**
  String get rotateLink;

  /// No description provided for @shareLinkMessage.
  ///
  /// In en, this message translates to:
  /// **'Join our meal order on MakanKira:'**
  String get shareLinkMessage;

  /// No description provided for @linkRotated.
  ///
  /// In en, this message translates to:
  /// **'Invite link reset — the old link no longer works.'**
  String get linkRotated;

  /// No description provided for @storageFullTitle.
  ///
  /// In en, this message translates to:
  /// **'Storage full'**
  String get storageFullTitle;

  /// No description provided for @storageFullBody.
  ///
  /// In en, this message translates to:
  /// **'The app\'s storage is full, so your change couldn\'t be saved. Please delete old meal sessions or history to free up space, then try again.'**
  String get storageFullBody;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'ms', 'zh'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'ms':
      return AppLocalizationsMs();
    case 'zh':
      return AppLocalizationsZh();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
