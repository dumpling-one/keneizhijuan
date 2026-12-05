import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/paper.dart';
import '../providers/app_provider.dart';
import '../utils/constants.dart';
import '../services/api_service.dart';
import '../widgets/question_card.dart';
import '../widgets/loading_overlay.dart';
import 'result_page.dart';

class ExamPage extends StatefulWidget {
  final String paperType; // pre_test | practice | final_test
  const ExamPage({super.key, required this.paperType});

  @override
  State<ExamPage> createState() => _ExamPageState();
}

class _ExamPageState extends State<ExamPage> {
  Paper? _paper;
  int _currentIndex = 0;
  bool _isLoading = false;
  bool _isSubmitting = false;
  String? _error;
  final Map<String, String> _answers = {};
  Timer? _timer;
  int _remainingSeconds = 0;
  bool _submitted = false;

  String get _typeLabel {
    switch (widget.paperType) {
      case 'pre_test':
        return '摸底模拟测验';
      case 'practice':
        return '定向补练卷';
      case 'final_test':
        return '终结性考试';
      default:
        return '考试';
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final provider = context.read<AppProvider>();
      final papers = await provider.loadPapers(paperType: widget.paperType);

      if (papers.isEmpty) {
        setState(() => _error = '暂无可用的$_typeLabel');
        return;
      }

      final detail = await provider.loadPaperDetail(papers.first.id);
      setState(() {
        _paper = detail;
        _remainingSeconds = detail.duration * 60;
      });
      _startTimer();
    } on ApiException catch (e) {
      setState(() => _error = e.message);
    } catch (_) {
      setState(() => _error = '加载失败，请检查网络');
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _startTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_remainingSeconds <= 0) {
        timer.cancel();
        if (!_submitted) {
          _autoSubmit();
        }
        return;
      }
      setState(() => _remainingSeconds--);
    });
  }

  String _formatTime(int seconds) {
    final m = (seconds ~/ 60).toString().padLeft(2, '0');
    final s = (seconds % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  Future<void> _confirmAndSubmit() async {
    if (_paper == null) return;
    final unanswered = _paper!.questions.where((q) {
      final ans = _answers[q.id.toString()];
      return ans == null || ans.isEmpty;
    }).length;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('提交试卷'),
        content: Text(unanswered > 0
            ? '还有 $unanswered 题未作答，确定提交吗？'
            : '确定提交试卷吗？'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('继续答题'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('确定提交'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await _submit();
  }

  Future<void> _autoSubmit() async {
    if (_submitted) return;
    _submitted = true;
    _timer?.cancel();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('时间到，自动提交')),
    );
    await _submit();
  }

  Future<void> _submit() async {
    if (_paper == null) return;
    setState(() => _isSubmitting = true);
    _timer?.cancel();
    try {
      final provider = context.read<AppProvider>();
      final data = await provider.submitAnswer(
        paperId: _paper!.id,
        answers: _answers,
      );

      if (!mounted) return;

      // 如果是补练卷且未达标，弹窗提示
      final isPass = data['isPass'] as bool? ?? true;
      if (widget.paperType == 'practice' && !isPass) {
        if (mounted) {
          await showDialog(
            context: context,
            builder: (ctx) => AlertDialog(
              title: const Text('未达标'),
              content: const Text(
                '本次定向补练卷未达到 60 分，系统已为您生成下一套补练卷。\n\n请继续努力，每卷≥60分即可解锁终结考试。',
              ),
              actions: [
                ElevatedButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                  },
                  child: const Text('我知道了'),
                ),
              ],
            ),
          );
        }
      }

      if (!mounted) return;

      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => ResultPage(
            resultData: data,
            paper: _paper!,
            paperType: widget.paperType,
          ),
        ),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('提交失败：${e.message}')),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('提交失败，请重试')),
      );
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(_typeLabel),
        leading: _isSubmitting
            ? null
            : IconButton(
                onPressed: () async {
                  final confirm = await showDialog<bool>(
                    context: context,
                    builder: (ctx) => AlertDialog(
                      title: const Text('退出考试？'),
                      content: const Text('退出后本次作答不会提交'),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(ctx, false),
                          child: const Text('继续答题'),
                        ),
                        TextButton(
                          onPressed: () => Navigator.pop(ctx, true),
                          child: const Text('退出'),
                        ),
                      ],
                    ),
                  );
                  if (confirm == true && mounted) {
                    _timer?.cancel();
                    Navigator.of(ctx).pop();
                  }
                },
                icon: const Icon(Icons.arrow_back),
              ),
        actions: [
          if (_paper != null)
            Padding(
              padding: const EdgeInsets.only(right: 16),
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 12, vertical: 4),
                  decoration: BoxDecoration(
                    color: _remainingSeconds < 300
                        ? AppColors.redLight
                        : AppColors.blueLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.timer,
                        size: 16,
                        color: _remainingSeconds < 300
                            ? AppColors.red
                            : AppColors.primary,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        _formatTime(_remainingSeconds),
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.bold,
                          color: _remainingSeconds < 300
                              ? AppColors.red
                              : AppColors.primary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
      backgroundColor: AppColors.background,
      body: LoadingOverlay(
        isLoading: _isSubmitting,
        message: 'AI 正在批阅中...',
        child: _isLoading && _paper == null
            ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
            : _buildBody(),
      ),
    );
  }

  Widget _buildBody() {
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 56, color: AppColors.gray),
              const SizedBox(height: 10),
              Text(_error!, style: const TextStyle(color: AppColors.gray)),
              if (widget.paperType == 'final_test') ...[
                const SizedBox(height: 18),
                const Text(
                  '请先完成摸底测试和定向补练卷，每卷≥60分即可解锁终结考试',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.gray, fontSize: 13),
                ),
              ],
            ],
          ),
        ),
      );
    }

    if (_paper == null) {
      return const Center(child: CircularProgressIndicator());
    }

    final total = _paper!.questions.length;
    return Column(
      children: [
        _buildProgressBar(),
        Expanded(
          child: PageView.builder(
            itemCount: total,
            onPageChanged: (idx) {
              setState(() => _currentIndex = idx);
            },
            itemBuilder: (ctx, index) {
              final q = _paper!.questions[index];
              return SingleChildScrollView(
                padding: const EdgeInsets.all(AppSizes.padding),
                child: QuestionCard(
                  index: index + 1,
                  question: q,
                  initialAnswer: _answers[q.id.toString()],
                  onAnswerChange: (ans) {
                    setState(() {
                      _answers[q.id.toString()] = ans;
                    });
                  },
                ),
              );
            },
          ),
        ),
        _buildBottomBar(),
      ],
    );
  }

  Widget _buildProgressBar() {
    if (_paper == null) return const SizedBox.shrink();
    final total = _paper!.questions.length;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: Colors.white,
      child: Column(
        children: [
          Row(
            children: [
              Text(
                '第 ${_currentIndex + 1} / $total 题',
                style: const TextStyle(fontSize: 13, color: AppColors.gray),
              ),
              const Spacer(),
              Text(
                '已答 ${_answers.length}/$total',
                style: const TextStyle(fontSize: 13, color: AppColors.primary),
              ),
            ],
          ),
          const SizedBox(height: 6),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
              value: total > 0 ? (_currentIndex + 1) / total : 0,
              minHeight: 6,
              backgroundColor: AppColors.divider,
              valueColor: const AlwaysStoppedAnimation<Color>(AppColors.primary),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBottomBar() {
    if (_paper == null) return const SizedBox.shrink();
    final total = _paper!.questions.length;
    return Container(
      padding: const EdgeInsets.all(AppSizes.padding),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.06),
            blurRadius: 8,
            offset: const Offset(0, -2),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: SizedBox(
              height: 44,
              child: OutlinedButton(
                onPressed: _currentIndex > 0
                    ? () => setState(() => _currentIndex--)
                    : null,
                child: const Text('上一题'),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: SizedBox(
              height: 44,
              child: _currentIndex < total - 1
                  ? ElevatedButton(
                      onPressed: () => setState(() => _currentIndex++),
                      child: const Text('下一题'),
                    )
                  : ElevatedButton(
                      onPressed: _isSubmitting ? null : _confirmAndSubmit,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.green,
                      ),
                      child: const Text('提交'),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
