import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/app_provider.dart';
import '../utils/constants.dart';
import '../widgets/status_card.dart';
import 'login_page.dart';
import 'resource_page.dart';
import 'practice_page.dart';
import 'exam_page.dart';
import 'records_page.dart';
import 'chat_page.dart';

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  bool _isLoading = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _refreshAll();
    });
  }

  Future<void> _refreshAll() async {
    setState(() => _isLoading = true);
    try {
      await context.read<AppProvider>().loadCourses();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('加载失败，请检查网络')),
      );
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  Future<void> _logout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('提示'),
        content: const Text('确定要退出登录吗？'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('取消'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('确定',
                style: TextStyle(color: AppColors.red)),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await context.read<AppProvider>().logout();
    if (!mounted) return;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(builder: (_) => const LoginPage()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('课内智卷'),
        actions: [
          IconButton(
            onPressed: _logout,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: Consumer<AppProvider>(
        builder: (ctx, provider, _) {
          if (_isLoading && provider.courses.isEmpty) {
            return const Center(child: CircularProgressIndicator());
          }

          if (provider.courses.isEmpty) {
            return _buildNoCourse(ctx);
          }

          return RefreshIndicator(
            onRefresh: _refreshAll,
            color: AppColors.primary,
            child: ListView(
              padding: const EdgeInsets.all(AppSizes.padding),
              children: [
                _buildUserCard(ctx, provider),
                const SizedBox(height: AppSizes.padding),
                _buildStatusCard(provider),
                const SizedBox(height: AppSizes.padding),
                _buildFeatureGrid(ctx, provider),
                const SizedBox(height: 24),
              ],
            ),
          );
        },
      ),
    );
  }

  Widget _buildNoCourse(BuildContext ctx) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.class_, size: 64, color: AppColors.gray),
            const SizedBox(height: 16),
            const Text(
              '您还没有加入任何课程',
              style: TextStyle(fontSize: 16, color: AppColors.dark),
            ),
            const SizedBox(height: 6),
            Text(
              '请联系老师获取课程码',
              style: TextStyle(fontSize: 13, color: AppColors.gray),
            ),
            const SizedBox(height: 20),
            SizedBox(
              width: 200,
              child: ElevatedButton(
                onPressed: _showJoinCourseDialog,
                child: const Text('加入课程'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildUserCard(BuildContext ctx, AppProvider provider) {
    final user = provider.user;
    final courses = provider.courses;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      ),
      child: Row(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: Text(
              (user?.name ?? '?').isNotEmpty
                  ? (user?.name ?? '').characters.first.toUpperCase()
                  : '?',
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.bold,
                color: AppColors.primary,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  user?.name ?? '学生',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 17,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 2),
                if (provider.currentCourse != null)
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.25),
                      borderRadius: BorderRadius.circular(4),
                    ),
                    child: Text(
                      provider.currentCourse!.name,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 12,
                      ),
                    ),
                  ),
              ],
            ),
          ),
          if (courses.length > 1)
            PopupMenuButton<int>(
              child: const Icon(Icons.swap_horiz, color: Colors.white),
              onSelected: (index) {
                final course = courses[index];
                provider.setCurrentCourse(course);
              },
              itemBuilder: (_) => courses.asMap().entries.map((entry) {
                return PopupMenuItem<int>(
                  value: entry.key,
                  child: Text(entry.value.name),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }

  Widget _buildStatusCard(AppProvider provider) {
    // 根据状态决定展示内容
    final unlocked = provider.isFinalExamUnlocked;

    if (unlocked) {
      return const StatusCard(
        type: StatusType.success,
        icon: Icons.check_circle,
        title: '恭喜！您已达标',
        message: '可随时参加终结性考试，加油冲击高分！',
      );
    }

    // 未达标：展示需要补练
    return StatusCard(
      type: StatusType.danger,
      icon: Icons.warning_amber,
      title: '请先完成前置测试',
      message: provider.failedPracticeCount > 0
          ? '已完成 ${provider.failedPracticeCount} 套定向补练卷，每卷≥60分即可解锁终结考试'
          : '请先完成摸底测试，了解自己的薄弱点',
    );
  }

  Widget _buildFeatureGrid(BuildContext ctx, AppProvider provider) {
    final items = <_FeatureItem>[
      _FeatureItem(
        icon: Icons.menu_book,
        iconColor: AppColors.primary,
        bgColor: AppColors.blueLight,
        label: '课程资料',
        onTap: () => Navigator.of(ctx).push(
          MaterialPageRoute(builder: (_) => const ResourcePage()),
        ),
      ),
      _FeatureItem(
        icon: Icons.edit_note,
        iconColor: const Color(0xFFFF9500),
        bgColor: const Color(0xFFFFF5E6),
        label: '前置自主练习',
        onTap: () => Navigator.of(ctx).push(
          MaterialPageRoute(
              builder: (_) => const PracticePage(autogenerate: true)),
        ),
      ),
      _FeatureItem(
        icon: Icons.assignment,
        iconColor: const Color(0xFF5856D6),
        bgColor: const Color(0xFFECEAFD),
        label: '摸底模拟测验',
        onTap: () => _goToExam(ctx, 'pre_test'),
      ),
      _FeatureItem(
        icon: Icons.refresh,
        iconColor: AppColors.red,
        bgColor: AppColors.redLight,
        label: '定向补练卷',
        borderColor: AppColors.red,
        onTap: () => _goToExam(ctx, 'practice'),
      ),
      _FeatureItem(
        icon: Icons.target,
        iconColor: provider.isFinalExamUnlocked
            ? AppColors.green
            : AppColors.gray,
        bgColor: provider.isFinalExamUnlocked
            ? AppColors.greenLight
            : const Color(0xFFE5E7EB),
        label: '终结性考试',
        disabled: !provider.isFinalExamUnlocked,
        onTap: provider.isFinalExamUnlocked
            ? () => _goToExam(ctx, 'final_test')
            : null,
      ),
      _FeatureItem(
        icon: Icons.bar_chart,
        iconColor: const Color(0xFFFF2D55),
        bgColor: const Color(0xFFFFE4E9),
        label: '学习记录',
        onTap: () => Navigator.of(ctx).push(
          MaterialPageRoute(builder: (_) => const RecordsPage()),
        ),
      ),
      _FeatureItem(
        icon: Icons.smart_toy,
        iconColor: const Color(0xFFFF9500),
        bgColor: const Color(0xFFFFF0D9),
        label: 'AI豆包答疑',
        onTap: () => Navigator.of(ctx).push(
          MaterialPageRoute(builder: (_) => const ChatPage()),
        ),
      ),
    ];

    return GridView.count(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      crossAxisCount: 2,
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 1.15,
      children: items.map((it) => _buildFeatureItem(it)).toList(),
    );
  }

  Widget _buildFeatureItem(_FeatureItem item) {
    final disabled = item.disabled;
    return InkWell(
      onTap: disabled ? null : item.onTap,
      borderRadius: BorderRadius.circular(AppSizes.cardRadius),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppSizes.cardRadius),
          border: item.borderColor != null
              ? Border.all(color: item.borderColor!, width: 2)
              : Border.all(color: AppColors.divider),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.03),
              blurRadius: 6,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Opacity(
          opacity: disabled ? 0.45 : 1,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: item.bgColor,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(item.icon, color: item.iconColor, size: 26),
              ),
              const Spacer(),
              Text(
                item.label,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                  color: AppColors.dark,
                ),
              ),
              if (disabled)
                const Text(
                  '未解锁',
                  style: TextStyle(fontSize: 11, color: AppColors.gray),
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _goToExam(BuildContext ctx, String type) {
    Navigator.of(ctx).push(
      MaterialPageRoute(
        builder: (_) => ExamPage(paperType: type),
      ),
    );
  }

  Future<void> _showJoinCourseDialog() async {
    final code = await showDialog<String>(
      context: context,
      builder: (ctx) {
        final controller = TextEditingController();
        return AlertDialog(
          title: const Text('加入课程'),
          content: TextField(
            controller: controller,
            decoration: const InputDecoration(labelText: '课程码'),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, null),
              child: const Text('取消'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(ctx, controller.text.trim()),
              child: const Text('加入'),
            ),
          ],
        );
      },
    );
    if (code == null || code.isEmpty) return;
    try {
      await context.read<AppProvider>().joinCourse(courseCode: code);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('加入成功')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('加入失败：$e')),
      );
    }
  }
}

class _FeatureItem {
  final IconData icon;
  final Color iconColor;
  final Color bgColor;
  final String label;
  final VoidCallback? onTap;
  final bool disabled;
  final Color? borderColor;

  const _FeatureItem({
    required this.icon,
    required this.iconColor,
    required this.bgColor,
    required this.label,
    this.onTap,
    this.disabled = false,
    this.borderColor,
  });
}
