import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'providers/app_provider.dart';
import 'utils/theme.dart';
import 'utils/constants.dart';
import 'pages/login_page.dart';
import 'pages/home_page.dart';

void main() {
  runApp(const JavaStudentApp());
}

class JavaStudentApp extends StatelessWidget {
  const JavaStudentApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider(
      create: (_) => AppProvider()..init(),
      child: MaterialApp(
        title: '课内智卷 - Java 智能测评',
        debugShowCheckedModeBanner: false,
        theme: buildAppTheme(),
        initialRoute: RouteNames.login,
        routes: {
          RouteNames.login: (_) => const LoginPage(),
          RouteNames.home: (_) => const HomePage(),
        },
        home: _buildHome(),
      ),
    );
  }

  Widget _buildHome() {
    return Consumer<AppProvider>(
      builder: (ctx, provider, _) {
        // init runs in provider constructor
        if (provider.user != null && provider.token != null) {
          return const HomePage();
        }
        return const LoginPage();
      },
    );
  }
}
