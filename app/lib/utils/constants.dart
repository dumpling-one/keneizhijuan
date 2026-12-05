import 'package:flutter/material.dart';

class AppColors {
  static const Color primary = Color(0xFF2B78E4);
  static const Color background = Color(0xFFF5F7FA);
  static const Color red = Color(0xFFFF4444);
  static const Color green = Color(0xFF34C759);
  static const Color gray = Color(0xFF8E8E93);
  static const Color dark = Color(0xFF1C1C1E);
  static const Color card = Colors.white;
  static const Color divider = Color(0xFFE5E7EB);
  static const Color blueLight = Color(0xFFE8F1FE);
  static const Color redLight = Color(0xFFFFE8E8);
  static const Color greenLight = Color(0xFFE6F9EC);
}

class AppSizes {
  static const double cardRadius = 12.0;
  static const double buttonRadius = 8.0;
  static const double padding = 16.0;
  static const double smallPadding = 8.0;
}

class ApiConfig {
  // Android 模拟器访问宿主机
  // 真机调试改为你的电脑局域网 IP，如 http://192.168.1.100:3000/api
  static const String baseUrl = 'http://10.0.2.2:3000/api';

  static String get endpointLogin => '$baseUrl/user/login';
  static String get endpointCourseList => '$baseUrl/course/list';
  static String get endpointCourseJoin => '$baseUrl/course/join';
  static String get endpointResourceList => '$baseUrl/resource/list';
  static String get endpointPaperList => '$baseUrl/paper/list';
  static String get endpointPaperDetail => '$baseUrl/paper';
  static String get endpointAnswerSubmit => '$baseUrl/answer/submit';
  static String get endpointRecords => '$baseUrl/answer/records';
  static String get endpointFinalExamPermission => '$baseUrl/permission/final-exam';
  static String get endpointChatSend => '$baseUrl/chat/send';
  static String get endpointChatHistory => '$baseUrl/chat/history';
  static String get endpointGeneratePractice => '$baseUrl/paper/generate-practice';
}

class RouteNames {
  static const String login = '/login';
  static const String home = '/home';
  static const String resource = '/resource';
  static const String practice = '/practice';
  static const String exam = '/exam';
  static const String result = '/result';
  static const String records = '/records';
  static const String chat = '/chat';
}
