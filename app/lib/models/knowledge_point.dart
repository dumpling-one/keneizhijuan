class KnowledgePoint {
  final int id;
  final String name;
  final String? description;
  final String? category;

  KnowledgePoint({
    required this.id,
    required this.name,
    this.description,
    this.category,
  });

  factory KnowledgePoint.fromJson(Map<String, dynamic> json) {
    return KnowledgePoint(
      id: json['id'] as int,
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      category: json['category'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'description': description,
        'category': category,
      };
}
