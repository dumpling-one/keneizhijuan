-- 课内智卷 数据库初始化脚本
CREATE DATABASE IF NOT EXISTS java_exam_system DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE java_exam_system;

-- 用户主表：区分role：leader(课程组长) / teacher(普通教师) / student(学生)
CREATE TABLE IF NOT EXISTS `user` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `account` VARCHAR(50) NOT NULL COMMENT '账号：leader/教师工号/学生学号',
  `password` VARCHAR(100) NOT NULL,
  `role` ENUM('leader','teacher','student') NOT NULL COMMENT '课程组长、普通教师、学生',
  `name` VARCHAR(50) NOT NULL,
  `class_name` VARCHAR(50) DEFAULT NULL COMMENT '学生所属班级',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_account (`account`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- 预置课程组长账号 leader，初始密码123456
INSERT IGNORE INTO `user` (`account`,`password`,`role`,`name`) VALUES ('leader','123456','leader','课程组长');

-- 课程表，绑定授课教师id
CREATE TABLE IF NOT EXISTS `course` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `course_name` VARCHAR(100) NOT NULL,
  `category_name` VARCHAR(50) DEFAULT '未分类' COMMENT '课程大类，如 Java/Python',
  `class_name` VARCHAR(50) DEFAULT NULL COMMENT '面向班级，如 Java1班',
  `semester` VARCHAR(50) NOT NULL,
  `teacher_id` INT NOT NULL COMMENT '授课教师user_id',
  `course_code` VARCHAR(50) NOT NULL COMMENT '课程加入码',
  `course_intro` TEXT,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_course_code (`course_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='课程表';

-- 课程资源表
CREATE TABLE IF NOT EXISTS `course_resource` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `course_id` INT NOT NULL,
  `file_name` VARCHAR(200) NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `file_type` VARCHAR(50) NOT NULL,
  `category` VARCHAR(20) DEFAULT '讲义类' COMMENT 'PPT类/讲义类/习题类',
  `uploader_id` INT NOT NULL COMMENT '上传者user_id',
  `is_available` TINYINT DEFAULT 1 COMMENT '1上架 0下架',
  `parse_status` VARCHAR(30) DEFAULT 'waiting' COMMENT 'waiting/parsing/success/fail',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='课程资料表';

-- 知识点表（层级结构由课程资料 AI 解析生成）
CREATE TABLE IF NOT EXISTS `knowledge_point` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `course_id` INT NOT NULL,
  `parent_id` INT DEFAULT 0,
  `name` VARCHAR(100) NOT NULL,
  `explanation` TEXT NULL COMMENT 'AI 或教师整理的解析/讲解',
  `is_key` TINYINT DEFAULT 0 COMMENT '重点标记',
  `sort_order` INT DEFAULT 0 COMMENT '同级排序',
  `source_resource_id` INT DEFAULT NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='Java知识点表';

-- 学生知识点个人覆盖（仅本人可见，教师更新后仍以教师版本为基准）
CREATE TABLE IF NOT EXISTS `student_knowledge_override` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `knowledge_point_id` INT NOT NULL,
  `explanation` TEXT NULL COMMENT '学生个人解析覆盖',
  `is_key` TINYINT NULL COMMENT '学生个人重点标记覆盖',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_student_kp (`student_id`, `knowledge_point_id`),
  KEY idx_kp (`knowledge_point_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='学生知识点个人覆盖';

-- 试卷表，区分试卷类型
CREATE TABLE IF NOT EXISTS `paper` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `course_id` INT NOT NULL,
  `paper_type` ENUM('pre_test','practice','final_test','daily_practice') NOT NULL COMMENT '摸底/补练/终结考试/考前练习',
  `title` VARCHAR(100) NOT NULL,
  `file_name` VARCHAR(255) DEFAULT NULL COMMENT '上传的试卷原始文件名',
  `file_path` VARCHAR(255) DEFAULT NULL COMMENT '上传的试卷存储路径',
  `student_id` INT DEFAULT NULL COMMENT '针对单个学生的补练卷',
  `start_time` DATETIME NULL,
  `end_time` DATETIME NULL,
  `is_publish` TINYINT DEFAULT 0,
  `publish_time` DATETIME NULL COMMENT '发布时间',
  `create_by` INT NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='试卷表';

-- 题目表
CREATE TABLE IF NOT EXISTS `question` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `paper_id` INT NOT NULL,
  `knowledge_point_id` INT NULL,
  `difficulty` ENUM('simple','middle','hard') NOT NULL,
  `question_type` ENUM('single','multi','code') NOT NULL COMMENT '单选/多选/编程题',
  `title` TEXT NOT NULL,
  `option_a` VARCHAR(500) NULL,
  `option_b` VARCHAR(500) NULL,
  `option_c` VARCHAR(500) NULL,
  `option_d` VARCHAR(500) NULL,
  `answer` TEXT NULL,
  `analysis` TEXT NULL,
  `score` INT DEFAULT 3 COMMENT '分值：单选3 多选4 编程10',
  `source_resource_id` INT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='题目表';

-- 学生答卷记录表
CREATE TABLE IF NOT EXISTS `student_paper_record` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `paper_id` INT NOT NULL,
  `score` DECIMAL(5,1) NULL,
  `student_answers` TEXT NULL COMMENT 'JSON格式学生答案',
  `ai_feedback` TEXT NULL COMMENT '批阅详细反馈JSON',
  `submit_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `is_pass` TINYINT DEFAULT 0 COMMENT '1≥60，0<60',
  `compare_report` TEXT NULL COMMENT '摸底vs终结对比报告'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='答卷记录';

-- 知识点掌握情况表（统计错误频次，AI出题依据）
CREATE TABLE IF NOT EXISTS `knowledge_master` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `knowledge_point_id` INT NOT NULL,
  `difficulty` ENUM('simple','middle','hard'),
  `answer_result` ENUM('right','wrong') NOT NULL,
  `practice_count` INT DEFAULT 0,
  `wrong_count` INT NOT NULL DEFAULT 0,
  `last_practice_time` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识点掌握记录';

-- 聊天记录表（豆包答疑）
CREATE TABLE IF NOT EXISTS `chat_record` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `conversation_id` INT NULL,
  `student_id` INT NOT NULL,
  `course_id` INT NULL,
  `message` TEXT NOT NULL,
  `role` ENUM('user','assistant') NOT NULL,
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  KEY idx_conversation (`conversation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='答疑对话记录';

-- 智学小卷会话表（记忆仅保留 7 天）
CREATE TABLE IF NOT EXISTS `chat_conversation` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `course_id` INT NULL,
  `title` VARCHAR(100) DEFAULT '新的对话',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_student_course (`student_id`, `course_id`),
  KEY idx_updated (`updated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智学小卷会话（记忆保留7天）';

-- 学生课程权限表（终结考试解锁控制）
CREATE TABLE IF NOT EXISTS `student_course_permission` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `course_id` INT NOT NULL,
  `is_final_exam_unlock` TINYINT DEFAULT 0 COMMENT '0未解锁，1解锁',
  `unlock_time` DATETIME NULL,
  UNIQUE KEY uk_stu_course (`student_id`,`course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='终结考试权限';

-- 班级/学生课程关联表
CREATE TABLE IF NOT EXISTS `student_course` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `course_id` INT NOT NULL,
  `join_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_stu_course_join (`student_id`,`course_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='学生选课表';

-- 学生徽章表（考前练习激励与学习里程碑）
CREATE TABLE IF NOT EXISTS `student_badge` (
  `id` INT PRIMARY KEY AUTO_INCREMENT,
  `student_id` INT NOT NULL,
  `badge_code` VARCHAR(50) NOT NULL COMMENT '徽章编码',
  `source_paper_id` INT DEFAULT NULL COMMENT '获得徽章时对应的试卷',
  `create_time` DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_student_badge` (`student_id`,`badge_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='学生徽章表';
