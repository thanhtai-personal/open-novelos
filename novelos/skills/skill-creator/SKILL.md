---
name: skill-creator
description: "Teaches AI how to create or update a NovelOS skill: define the job the skill does, gather live evidence, choose PROJECT vs SYSTEM scope, write instructionMd (steps as skeleton + principles + tests + examples + domain knowledge + guardrails), set indexing (category, keywords, triggers, taskTypes), create via MCP createProjectSkill / createProjectSkillVersion or via repo PR for system skills, then verify live. Use when the user asks to create or update a skill, or when a gap in the skill system is found."
---

# skill-creator — dạy AI tạo/sửa skill cho NovelOS

## Khi nào dùng skill này

- Người dùng yêu cầu tạo skill mới hoặc sửa skill có sẵn.
- AI phát hiện một khoảng trống trong hệ skill (một loại việc không có skill, một lỗi lặp lại, một quy tắc chỉ sống trong chat).
- KHÔNG tạo skill cho việc làm một lần. Một lần thì dặn trong chat là đủ.

## Skill là gì (định nghĩa chung)

Skill là một gói kiến thức làm việc có thể tái dùng, dành cho một loại việc cụ thể — dạy AI làm việc đó như người giỏi nghề, mà không cần giải thích lại mỗi lần. Một skill gồm 7 thành phần:

1. Khi nào dùng — tên + mô tả để AI nhận ra tình huống này thuộc về skill này.
2. Làm gì, theo thứ tự nào — step, là xương sống.
3. Làm sao biết là tốt — nguyên tắc, tiêu chuẩn, test có đạt/không đạt.
4. Cần biết gì — kiến thức chuyên môn, pattern, dữ liệu tham khảo.
5. Ví dụ tốt và xấu, kèm lý do.
6. Công cụ đi kèm — script, template, checklist nếu có.
7. Cái gì không được làm — lỗi thường gặp, và ai thắng khi có xung đột.

Step chỉ là xương, không phải toàn bộ skill. Quy trình không có phán đoán và kiến thức chỉ là công thức nấu ăn, không phải skill.

## Quy trình tạo skill — 8 bước

### Bước 1 — Định nghĩa công việc

Skill này làm việc gì, ở stage nào, thay đổi gì khi được load? Viết được bằng 1 câu thì mới tạo. Không viết được 1 câu thì chưa hiểu việc, đừng tạo.

### Bước 2 — Thu thập bằng chứng live

Đọc skill đang có trước khi tạo skill mới: searchStorySkills / listSkills / getStorySkill với purpose ADMIN (để không tính vào usageCount creative). Đọc instructionMd + referencePaths của skill liên quan. Audit ví dụ thật. Không kết luận "thiếu" khi chưa đọc live — nhiều gap chỉ là chưa đọc, không phải không có.

### Bước 3 — Chọn phạm vi

- PROJECT: skill cho 1 project, tạo qua MCP (createProjectSkill cho skill mới, createProjectSkillVersion cho version mới). Mặc định chọn cái này trước.
- SYSTEM (NOVELOS): skill cho mọi project. KHÔNG có tool MCP nào tạo/sửa system skill. Chỉ qua sửa code repo + mở PR, theo ADR-006, tác giả review/merge.
- Chỉ nâng PROJECT lên SYSTEM sau khi skill chứng minh được trên việc thật. requestProjectSkillPromotion chỉ xin review, không phê duyệt.

### Bước 4 — Viết instructionMd

Step làm xương + nguyên tắc + test có điều kiện đạt/không đạt + ví dụ giữ/loại + kiến thức chuyên môn + guardrail. Ngôn ngữ theo project (tiếng Việt cho skill viết văn Thiên đạo chi lộ). Tối đa 32768 ký tự. Viết chặt, không dài dòng. Mỗi câu phải giúp AI làm việc tốt hơn — câu nào không giúp thì xóa.

### Bước 5 — Đặt indexing

- name: slug lowercase, chỉ chữ thường/số/gạch nối (VD: skill-creator). Tối đa 120 ký tự.
- description: tối đa 1024 ký tự, nêu công việc + khi nào dùng. Đây là thứ AI đọc đầu tiên để quyết định có load skill không — viết rõ công việc, không viết khẩu hiệu.
- category: chọn 1 trong enum: ARC_OUTLINE, CHAPTER_OUTLINE, CHAPTER_WRITING, CONTINUITY, CRITIQUE, IDEATION, POV, REVISION, SCENE_WRITING, STYLE, XIANXIA_AUTHENTICITY. Không có category META — skill về tạo skill thì chọn IDEATION (ít sai nhất).
- keywords: tối đa 50, từ/cụm người dùng sẽ dùng khi nhắc tới công việc này.
- triggerPhrases: tối đa 30, câu người dùng sẽ nói khi cần skill này.
- negativeTriggers: tối đa 30, câu dễ nhầm nhưng KHÔNG dùng skill này.
- taskTypes: chọn từ enum: write_chapter, prose_revise, outline_edit, outline_generation, create_outline_proposal, outline_revision, outline_regeneration, outline_rewrite, create_revision, chapter_list_edit, chapter_map_generation, canon_edit, character_edit, faction_edit, audit_conflict, writing_feedback, skill_update, research_lookup. Skill về tạo/sửa skill thì dùng skill_update.
- writingFacets: tối đa 30 chuỗi tự do (VD: skill-creation, meta-skill, indexing).
- Mỗi field phải phản ánh đúng công việc thật, không viết theo mong muốn.

### Bước 6 — Tạo

- Skill mới: createProjectSkill. Cần idempotencyKey duy nhất cho mỗi lần tạo (VD: ten-skill-create-YYYYMMDD). Giữ nguyên key khi retry cùng một lần tạo; đổi key khi tạo skill khác.
- Cập nhật skill có sẵn: createProjectSkillVersion. Cần skillId + expectedVersion lấy live từ listSkills — KHÔNG được đoán version. expectedVersion phải khớp version hiện tại, nếu không server từ chối để tránh ghi đè.
- System skill: sửa code repo + mở PR. Không có đường MCP.

### Bước 7 — Xác minh live

Đọc lại skill vừa tạo bằng getStorySkill, đối chiếu tên/version/nội dung với bản đã nộp. Báo lại skill ID + version cho người dùng. Chưa xác minh thì chưa gọi là "xong" — một lần tạo thành công trên tool chưa chứng minh skill đã vào đúng chỗ.

### Bước 8 — Thử trên việc thật trước khi nâng cấp

Skill chỉ "xong" khi nó thay đổi việc thật theo hướng tốt, không phải khi nó được tạo ra. Dùng skill đó làm 1–2 việc thật, xem nó chặn được lỗi cũ không, rồi mới đề xuất promote lên SYSTEM.

## Guardrail — không được làm

- Không trùng lặp: skill đã có thì trỏ tới hoặc thêm version mới, không tạo skill song song làm cùng việc.
- Không nói quá khoảng trống: xác minh live trước khi kết luận thiếu.
- Không đưa style vào skill: luật giọng văn thuộc Style Profile. Skill chỉ được dùng mẫu giọng để hiệu chuẩn.
- Không đưa luật viết vào canon: canon là luật truyện, không phải hướng dẫn viết.
- Không đoán version: expectedVersion lấy live từ listSkills.
- Văn của tác giả thắng: tác giả viết khác skill thì văn tác giả thắng, skill không được sửa văn tác giả.
- Không tự approve/promote: tạo skill không đồng nghĩa phê duyệt. Promotion là yêu cầu riêng, tác giả quyết.
- Không tạo skill từ một ví dụ duy nhất: một lỗi chỉ gặp một lần thì sửa trong chat, không tạo skill.

## Ví dụ tốt / xấu

- Tốt: outline-node-purpose-check — một công việc duy nhất (kiểm tra node purpose), có test (node phải là 1 chuyển động nhân quả, L2 phải có 2+ tuyến), có version, được cập nhật qua MCP (v2, v3).
- Xấu: skill chỉ là danh sách luật style không có step/test — AI đọc xong không biết làm gì trước, làm gì sau, và làm sao biết mình làm đúng.
