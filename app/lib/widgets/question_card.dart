import 'package:flutter/material.dart';
import '../models/question.dart';
import '../utils/constants.dart';

typedef OnAnswerChange = void Function(String answer);

class QuestionCard extends StatefulWidget {
  final int index;
  final Question question;
  final String? initialAnswer;
  final OnAnswerChange onAnswerChange;

  const QuestionCard({
    super.key,
    required this.index,
    required this.question,
    required this.onAnswerChange,
    this.initialAnswer,
  });

  @override
  State<QuestionCard> createState() => _QuestionCardState();
}

class _QuestionCardState extends State<QuestionCard> {
  late TextEditingController _codeController;
  String _selectedSingle = '';
  final Set<String> _selectedMultiple = {};

  @override
  void initState() {
    super.initState();
    _codeController = TextEditingController(text: widget.initialAnswer ?? '');
    if (widget.question.type == 'single' || widget.question.type == 'judge') {
      _selectedSingle = widget.initialAnswer ?? '';
    } else if (widget.question.type == 'multiple') {
      final raw = widget.initialAnswer ?? '';
      if (raw.isNotEmpty) {
        _selectedMultiple.addAll(raw.split(',').where((e) => e.isNotEmpty));
      }
    }
    _syncAnswer();
  }

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  void _syncAnswer() {
    String answer;
    switch (widget.question.type) {
      case 'single':
      case 'judge':
        answer = _selectedSingle;
        break;
      case 'multiple':
        answer = (_selectedMultiple.toList()..sort()).join(',');
        break;
      case 'code':
      default:
        answer = _codeController.text;
    }
    widget.onAnswerChange(answer);
  }

  String _optionLabel(String letter, String? content) {
    if (content == null) return '';
    return '$letter. $content';
  }

  Widget _buildOptionTile({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppSizes.buttonRadius),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        margin: const EdgeInsets.only(bottom: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.blueLight : Colors.white,
          borderRadius: BorderRadius.circular(AppSizes.buttonRadius),
          border: Border.all(
            color: selected ? AppColors.primary : AppColors.divider,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: selected ? AppColors.primary : Colors.transparent,
                border: Border.all(
                  color: selected ? AppColors.primary : AppColors.gray,
                  width: 2,
                ),
              ),
              alignment: Alignment.center,
              child: selected
                  ? const Icon(Icons.check, size: 14, color: Colors.white)
                  : null,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                label,
                style: TextStyle(
                  color: selected ? AppColors.primary : AppColors.dark,
                  fontSize: 14,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSingleOrJudge() {
    final q = widget.question;
    if (q.type == 'judge') {
      return Column(
        children: [
          _buildOptionTile(
            label: '正确',
            selected: _selectedSingle == '正确',
            onTap: () {
              setState(() => _selectedSingle = '正确');
              _syncAnswer();
            },
          ),
          _buildOptionTile(
            label: '错误',
            selected: _selectedSingle == '错误',
            onTap: () {
              setState(() => _selectedSingle = '错误');
              _syncAnswer();
            },
          ),
        ],
      );
    }

    return Column(
      children: [
        if (q.optionA != null)
          _buildOptionTile(
            label: _optionLabel('A', q.optionA),
            selected: _selectedSingle == 'A',
            onTap: () {
              setState(() => _selectedSingle = 'A');
              _syncAnswer();
            },
          ),
        if (q.optionB != null)
          _buildOptionTile(
            label: _optionLabel('B', q.optionB),
            selected: _selectedSingle == 'B',
            onTap: () {
              setState(() => _selectedSingle = 'B');
              _syncAnswer();
            },
          ),
        if (q.optionC != null)
          _buildOptionTile(
            label: _optionLabel('C', q.optionC),
            selected: _selectedSingle == 'C',
            onTap: () {
              setState(() => _selectedSingle = 'C');
              _syncAnswer();
            },
          ),
        if (q.optionD != null)
          _buildOptionTile(
            label: _optionLabel('D', q.optionD),
            selected: _selectedSingle == 'D',
            onTap: () {
              setState(() => _selectedSingle = 'D');
              _syncAnswer();
            },
          ),
      ],
    );
  }

  Widget _buildMultiple() {
    final q = widget.question;
    void toggle(String letter) {
      setState(() {
        if (_selectedMultiple.contains(letter)) {
          _selectedMultiple.remove(letter);
        } else {
          _selectedMultiple.add(letter);
        }
        _syncAnswer();
      });
    }

    return Column(
      children: [
        if (q.optionA != null)
          _buildOptionTile(
            label: _optionLabel('A', q.optionA),
            selected: _selectedMultiple.contains('A'),
            onTap: () => toggle('A'),
          ),
        if (q.optionB != null)
          _buildOptionTile(
            label: _optionLabel('B', q.optionB),
            selected: _selectedMultiple.contains('B'),
            onTap: () => toggle('B'),
          ),
        if (q.optionC != null)
          _buildOptionTile(
            label: _optionLabel('C', q.optionC),
            selected: _selectedMultiple.contains('C'),
            onTap: () => toggle('C'),
          ),
        if (q.optionD != null)
          _buildOptionTile(
            label: _optionLabel('D', q.optionD),
            selected: _selectedMultiple.contains('D'),
            onTap: () => toggle('D'),
          ),
      ],
    );
  }

  Widget _buildCodeEditor() {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFF1E1E1E),
        borderRadius: BorderRadius.circular(AppSizes.buttonRadius),
      ),
      child: TextField(
        controller: _codeController,
        maxLines: 14,
        style: const TextStyle(
          fontFamily: 'monospace',
          color: Color(0xFFD4D4D4),
          fontSize: 13,
        ),
        decoration: const InputDecoration(
          hintText: '在这里编写 Java 代码...',
          hintStyle: TextStyle(color: Color(0xFF808080)),
          border: InputBorder.none,
          contentPadding: EdgeInsets.all(12),
        ),
        onChanged: (_) => _syncAnswer(),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final q = widget.question;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSizes.padding),
      margin: const EdgeInsets.only(bottom: AppSizes.padding),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(AppSizes.cardRadius),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(
                    horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.blueLight,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  q.typeLabel,
                  style: const TextStyle(
                      color: AppColors.primary, fontSize: 12),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '第 ${widget.index} 题',
                style: const TextStyle(
                    fontSize: 14, color: AppColors.gray),
              ),
              const Spacer(),
              Text(
                '${q.score} 分',
                style: const TextStyle(
                    fontSize: 13, color: AppColors.primary),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            q.content,
            style: const TextStyle(
              fontSize: 15,
              color: AppColors.dark,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 14),
          if (q.type == 'single' || q.type == 'judge') _buildSingleOrJudge(),
          if (q.type == 'multiple') _buildMultiple(),
          if (q.type == 'code') _buildCodeEditor(),
        ],
      ),
    );
  }
}
