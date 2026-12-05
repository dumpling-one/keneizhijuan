import 'package:flutter/foundation.dart';
import '../models/user.dart';
import '../models/course.dart';
import '../models/paper.dart';
import '../models/record.dart';
import '../utils/constants.dart';
import '../services/api_service.dart';
import '../services/auth_service.dart';

class AppProvider extends ChangeNotifier {
  final ApiService api;
  final AuthService auth;

  User? _user;
  User? get user => _user;

  String? _token;
  String? get token => _token;

  List<Course> _courses = [];
  List<Course> get courses => _courses;

  Course? _currentCourse;
  Course? get currentCourse => _currentCourse;

  bool _isFinalExamUnlocked = false;
  bool get isFinalExamUnlocked => _isFinalExamUnlocked;

  int _failedPracticeCount = 0;
  int get failedPracticeCount => _failedPracticeCount;

  AppProvider({ApiService? api, AuthService? auth})
      : api = api ?? ApiService(),
        auth = auth ?? AuthService(api ?? ApiService());

  Future<void> init() async {
    try {
      final token = await auth.loadToken();
      final user = await auth.loadUser();
      if (token != null && user != null) {
        _token = token;
        _user = user;
        notifyListeners();
        await loadCourses();
      }
    } catch (_) {}
  }

  Future<bool> login({
    required String account,
    required String password,
    String role = 'student',
  }) async {
    final result = await auth.login(
      account: account,
      password: password,
      role: role,
    );
    _token = result['token'] as String?;
    _user = result['user'] as User?;
    notifyListeners();
    return _token != null && _token!.isNotEmpty;
  }

  Future<void> logout() async {
    await auth.logout();
    _token = null;
    _user = null;
    _courses = [];
    _currentCourse = null;
    _isFinalExamUnlocked = false;
    notifyListeners();
  }

  Future<void> loadCourses() async {
    final data = await api.get(ApiConfig.endpointCourseList);
    final list = data['courses'] ?? data['data'] ?? [];
    _courses = (list as List<dynamic>)
        .map((e) => Course.fromJson(e as Map<String, dynamic>))
        .toList();
    if (_courses.isNone && _currentCourse == null) {
      _currentCourse = _courses.first;
      await loadFinalExamPermission();
    }
    notifyListeners();
  }

  Future<void> joinCourse({required String courseCode}) async {
    await api.post(ApiConfig.endpointCourseJoin, body: {'course_code': courseCode});
    await loadCourses();
  }

  Future<void> setCurrentCourse(Course course) async {
    _currentCourse = course;
    await loadFinalExamPermission();
    notifyListeners();
  }

  Future<void> loadFinalExamPermission() async {
    if (_currentCourse == null) return;
    final data = await api.get(
      ApiConfig.endpointFinalExamPermission,
      params: {'course_id': _currentCourse!.id},
    );
    _isFinalExamUnlocked = data['isFinalExamUnlocked'] as bool? ?? false;
    _failedPracticeCount = data['failedPracticeCount'] as int? ?? 0;
    notifyListeners();
  }

  // ---------- Resource ----------
  Future<List<dynamic>> loadResources() async {
    if (_currentCourse == null) return [];
    final data = await api.get(ApiConfig.endpointResourceList,
        params: {'course_id': _currentCourse!.id});
    return data['resources'] ?? data['data'] ?? [];
  }

  // ---------- Paper ----------
  Future<List<Paper>> loadPapers({required String paperType}) async {
    if (_currentCourse == null) return [];
    final params = <String, dynamic>{
      'course_id': _currentCourse!.id,
      'paper_type': paperType,
    };
    if (_user?.id != null) params['student_id'] = _user!.id;
    final data = await api.get(ApiConfig.endpointPaperList, params: params);
    final list = data['papers'] ?? data['data'] ?? [];
    return (list as List<dynamic>)
        .map((e) => Paper.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  Future<Paper> loadPaperDetail(int paperId) async {
    final data = await api.get('${ApiConfig.endpointPaperDetail}/$paperId');
    final paper = data['paper'] ?? data;
    return Paper.fromJson(paper as Map<String, dynamic>);
  }

  Future<Paper> generatePracticePaper() async {
    if (_currentCourse == null) throw Exception('未选择课程');
    final data = await api.post(ApiConfig.endpointGeneratePractice, body: {
      'course_id': _currentCourse!.id,
      'student_id': _user?.id,
    });
    final paper = data['paper'] ?? data;
    return Paper.fromJson(paper as Map<String, dynamic>);
  }

  // ---------- Answer ----------
  Future<Map<String, dynamic>> submitAnswer({
    required int paperId,
    required Map<String, String> answers,
  }) async {
    final data = await api.post(ApiConfig.endpointAnswerSubmit, body: {
      'paper_id': paperId,
      'answers': answers,
    });

    // Refresh permission state after submission
    try {
      await loadFinalExamPermission();
    } catch (_) {}

    return data;
  }

  // ---------- Records ----------
  Future<List<Record>> loadRecords() async {
    if (_currentCourse == null) return [];
    final data = await api.get(ApiConfig.endpointRecords,
        params: {'course_id': _currentCourse!.id});
    final list = data['records'] ?? data['data'] ?? [];
    return (list as List<dynamic>)
        .map((e) => Record.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  // ---------- Chat ----------
  Future<Map<String, dynamic>> sendChatMessage({required String message}) async {
    if (_currentCourse == null) throw Exception('未选择课程');
    return await api.post(ApiConfig.endpointChatSend, body: {
      'course_id': _currentCourse!.id,
      'message': message,
    });
  }

  Future<List<dynamic>> loadChatHistory() async {
    if (_currentCourse == null) return [];
    final data = await api.get(ApiConfig.endpointChatHistory,
        params: {'course_id': _currentCourse!.id});
    return data['messages'] ?? data['data'] ?? [];
  }
}
