import 'dart:convert';
import 'package:http/http.dart' as http;
import '../utils/constants.dart';

class ApiException implements Exception {
  final int code;
  final String message;

  ApiException({this.code = -1, required this.message});

  @override
  String toString() => 'ApiException($code): $message';

  factory ApiException.fromResponse(int statusCode, String body) {
    try {
      final json = jsonDecode(body) as Map<String, dynamic>;
      return ApiException(
        code: statusCode,
        message: json['message'] as String? ?? '请求失败',
      );
    } catch (_) {
      return ApiException(code: statusCode, message: '请求失败 ($statusCode)');
    }
  }
}

class ApiService {
  final http.Client _client;
  String? _token;

  ApiService({http.Client? client}) : _client = client ?? http.Client();

  void setToken(String? token) {
    _token = token;
  }

  String? get token => _token;

  Map<String, String> _headers({String? contentType}) {
    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (contentType != null) headers['Content-Type'] = contentType;
    if (_token != null && _token!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_token';
    }
    return headers;
  }

  Future<Map<String, dynamic>> get(String url,
      {Map<String, dynamic>? params}) async {
    final uri = Uri.parse(url).replace(
      queryParameters: params?.map((k, v) => MapEntry(k, v.toString())),
    );
    final response = await _client.get(uri, headers: _headers());
    return _handle(response);
  }

  Future<Map<String, dynamic>> post(String url,
      {Map<String, dynamic>? body}) async {
    final response = await _client.post(
      Uri.parse(url),
      headers: _headers(contentType: 'application/json'),
      body: body != null ? jsonEncode(body) : null,
    );
    return _handle(response);
  }

  Future<Map<String, dynamic>> put(String url,
      {Map<String, dynamic>? body}) async {
    final response = await _client.put(
      Uri.parse(url),
      headers: _headers(contentType: 'application/json'),
      body: body != null ? jsonEncode(body) : null,
    );
    return _handle(response);
  }

  Future<Map<String, dynamic>> delete(String url,
      {Map<String, dynamic>? params}) async {
    final uri = Uri.parse(url).replace(
      queryParameters: params?.map((k, v) => MapEntry(k, v.toString())),
    );
    final response = await _client.delete(uri, headers: _headers());
    return _handle(response);
  }

  Map<String, dynamic> _handle(http.Response response) {
    if (response.statusCode >= 200 && response.statusCode < 300) {
      final body = response.body;
      if (body.isEmpty) return {};
      try {
        final json = jsonDecode(body) as Map<String, dynamic>;
        if (json['code'] != null && json['code'] != 0) {
          throw ApiException(
            code: json['code'] as int,
            message: json['message'] as String? ?? '业务异常',
          );
        }
        return json;
      } catch (e) {
        if (e is ApiException) rethrow;
        throw ApiException(code: -1, message: '响应解析失败');
      }
    }
    throw ApiException.fromResponse(response.statusCode, response.body);
  }

  Future<void> close() async => _client.close();
}
