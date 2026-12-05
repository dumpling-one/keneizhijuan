import 'knowledge_point.dart';

class Question {
  final int id;
  final String type; // single, multiple, judge, code
  final String content;
  final String? optionA;
  final String? optionB;
  final String? optionC;
  final String? optionD;
  final String? correctAnswer;
  final String? analysis;
  final int score;
  final List<KnowledgePoint>? knowledgePoints;

  Question({
    required this.id,
    required this.type,
    required this.content,
    this.optionA,
    this.optionB,
    this.optionC,
    this.optionD,
    this.correctAnswer,
    this.analysis,
    this.score = 5,
    this.knowledgePoints,
  });

  factory Question.fromJson(Map<String, dynamic> json) {
    return Question(
      id: json['id'] as int,
      type: json['type'] as String? ?? 'single',
      content: json['content'] as String? ?? '',
      optionA: json['optionA'] as String?,
      optionB: json['optionB'] as String?,
      optionC: json['optionC'] as String?,
      optionD: json['optionD'] as String?,
      correctAnswer: json['correctAnswer'] as String?,
      analysis: json['analysis'] as String?,
      score: json['score'] as int? ?? 5,
      knowledgePoints: (json['knowledgePoints'] as List<dynamic>?)
              ?.map((e) => KnowledgePoint.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'type': type,
        'content': content,
        'optionA': optionA,
        'optionB': optionB,
        'optionC': optionC,
        'optionD': optionD,
        'correctAnswer': correctAnswer,
        'analysis': analysis,
        'score': score,
      };

  String get typeLabel {
    switch (type) {
      case 'single':
        return '单选题';
      case 'multiple':
        return '多选题';
      case 'judge':
        return '判断题';
      case 'code':
        return '编程题';
      default:
        return type;
    }
  }

  List<String> get options {
    final list = <String>[];
    if (optionA != null) list.add('A. $optionA');
    if (optionB != null) list.add('B. $optionB');
    if (optionC != null) list.add('C. $optionC');
    if (optionD != null) list.add('D. $optionD');
    return list;
  }
}
