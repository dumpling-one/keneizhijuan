import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/user.dart';
import '../utils/constants.dart';
import 'api_service.dart';

class AuthService {
  final ApiService api;
  static const _kToken = 'auth_token';
  static const _kUserJson = 'auth_user';

  AuthService(this.api);

  Future<Map<String, dynamic>> login({
    required String account,
    required String password,
    required String role,
  }) async {
    final data = await api.post(
      ApiConfig.endpointLogin,
      body: {'account': account, 'password': password, 'role': role},
    );

    final token = data['token'] as String? ?? '';
    final userJson = data['user'] as Map<String, dynamic>? ?? data;
    final user = User.fromJson(userJson);

    await saveToken(token);
    await saveUser(user);
    api.setToken(token);

    return {'token': token, 'user': user};
  }

  Future<void> saveToken(String token) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kToken, token);
  }

  Future<String?> loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString(_kToken);
    if (token != null && token.isNotEmpty) {
      api.setToken(token);
    }
    return token;
  }

  Future<void> saveUser(User user) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kUserJson, jsonEncode(user.toJson()));
  }

  Future<User?> loadUser() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_kUserJson);
    if (raw == null || raw.isEmpty) return null;
    try {
      final map = jsonDecode(raw) as Map<String, dynamic>;
      return User.fromJson(map);
    } catch (_) {
      return null;
    }
  }

  Future<void> logout() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kToken);
    await prefs.remove(_kUserJson);
    api.setToken(null);
  }

  Future<bool> isLoggedIn() async {
    final token = await loadToken();
    return token != null && token.isNotEmpty;
  }
}
