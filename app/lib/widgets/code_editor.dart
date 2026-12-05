import 'package:flutter/material.dart';
import '../utils/constants.dart';

class CodeEditor extends StatefulWidget {
  final String initialValue;
  final ValueChanged<String> onChanged;
  final String hintText;
  final int maxLines;
  final bool readOnly;

  const CodeEditor({
    super.key,
    this.initialValue = '',
    required this.onChanged,
    this.hintText = '在这里编写 Java 代码...',
    this.maxLines = 14,
    this.readOnly = false,
  });

  @override
  State<CodeEditor> createState() => _CodeEditorState();
}

class _CodeEditorState extends State<CodeEditor> {
  late TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: widget.initialValue);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFF1E1E1E),
        borderRadius: BorderRadius.circular(AppSizes.buttonRadius),
        border: Border.all(color: const Color(0xFF3C3C3C)),
      ),
      child: TextField(
        controller: _controller,
        maxLines: widget.maxLines,
        readOnly: widget.readOnly,
        style: const TextStyle(
          fontFamily: 'monospace',
          color: Color(0xFFD4D4D4),
          fontSize: 13,
        ),
        decoration: InputDecoration(
          hintText: widget.hintText,
          hintStyle: const TextStyle(color: Color(0xFF808080)),
          border: InputBorder.none,
          contentPadding: const EdgeInsets.all(12),
        ),
        onChanged: widget.onChanged,
      ),
    );
  }
}
