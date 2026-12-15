import 'package:flutter/painting.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../api/api_client.dart';
import '../../api/models.dart';
import 'google/gis.dart';

/// Current signed-in user (null when signed out). Loads /auth/me on startup.
class AuthController extends AsyncNotifier<AppUser?> {
  @override
  Future<AppUser?> build() async {
    final data = await ref.read(apiClientProvider).getJson('/auth/me');
    final user = data['user'];
    return user == null ? null : AppUser.fromJson(user as Map<String, dynamic>);
  }

  /// Exchange a verified provider credential for a session cookie.
  Future<void> signIn(String provider, String credential) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final data = await ref
          .read(apiClientProvider)
          .postJson('/auth/login', body: {'provider': provider, 'credential': credential});
      return AppUser.fromJson(data['user'] as Map<String, dynamic>);
    });
  }

  Future<void> signOut() async {
    Gis.signOut(); // clear GIS auto-select so the next sign-in shows the chooser
    await ref.read(apiClientProvider).postJson('/auth/logout');
    PaintingBinding.instance.imageCache.clear();
    PaintingBinding.instance.imageCache.clearLiveImages();
    state = const AsyncData(null);
  }

  /// Drop the session locally (no network call). Called when the server reports
  /// the session is no longer valid (HTTP 401), so the auth gate shows the
  /// login page; the user is returned to their page after signing in again.
  void markSignedOut() {
    PaintingBinding.instance.imageCache.clear();
    PaintingBinding.instance.imageCache.clearLiveImages();
    state = const AsyncData(null);
  }

  /// Update the signed-in user's profile (displayName, mobileNumber, preferredLanguage).
  Future<void> updateProfile(Map<String, dynamic> body) async {
    final data = await ref.read(apiClientProvider).patchJson('/me', body: body);
    state = AsyncData(AppUser.fromJson(data['user'] as Map<String, dynamic>));
  }
}

final authProvider = AsyncNotifierProvider<AuthController, AppUser?>(AuthController.new);
