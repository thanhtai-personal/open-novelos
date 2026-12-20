-- PROJECT skill index from PR #405. Apply manually before deploying the source removal.
-- Resolve the project by its data slug. Ambiguous or absent projects abort the transaction.
begin;
do $migration$
declare
  v_project_id uuid;
  v_latest public.story_skills%rowtype;
  v_inserted_id uuid;
begin
  select id into strict v_project_id
  from public.projects
  where slug = 'demo-story';

  perform pg_advisory_xact_lock(hashtextextended(v_project_id::text || ':demo-story-skill-index', 0));
  select * into v_latest
  from public.story_skills
  where project_id = v_project_id and slug = 'demo-story-skill-index'
  order by version desc, updated_at desc
  limit 1 for update;

  if v_latest.id is not null then
    -- Keep later edits, user-managed versions, and explicit archival decisions.
    if v_latest.source_hash = 'b70ca15a7ecf5ac1c865b79b992838b61be457a23649823ab460f57488c50b6e'
      or v_latest.created_by_type <> 'SYNC'
      or v_latest.source_ref is distinct from 'skills/demo-story-skill-index/SKILL.md'
      or v_latest.status <> 'ACTIVE'
      or greatest(v_latest.updated_at, coalesce(v_latest.source_updated_at, '-infinity'::timestamptz))
        >= '2026-10-23T22:44:28+07:00'::timestamptz then
      return;
    end if;
  end if;

  insert into public.story_skills (
    project_id, owner_user_id, slug, name, description, domain, category,
    status, version, instruction_md, retrieval_json, reference_files_json,
    tags, priority, source_ref, source_hash, source_updated_at, created_by_type
  ) values (
    v_project_id, null, 'demo-story-skill-index', 'demo-story-skill-index',
    'PROJECT router for Demo Story. Load relevant project skill guides before GLOBAL NovelOS creative skills for outlines, chapter planning and story reviews.', 'STORY', 'CHAPTER_OUTLINE',
    'ACTIVE', coalesce(v_latest.version + 1, 1),
    $project_skill_md$# Demo Story — chỉ mục skill dự án

## Giới hạn
Chỉ áp dụng cho project Demo Story. Không ghi canon ở đây, không biến hướng dẫn PROJECT thành GLOBAL, không thay thế quy trình tạo/dựng/duyệt do NovelOS quản lý.

## Nguyên tắc
- Với mọi task sáng tác: nạp ngữ cảnh canon và văn phong CURRENT, tra các skill PROJECT còn ACTIVE phù hợp trước, sau đó nạp GLOBAL NovelOS để bổ sung kỹ thuật chung.
- Với làm mới / phân nhánh dàn ý: trước hết dùng `demo-story-living-outline-generation-project` để hình thành nhiều diễn tiến độc lập (nếu skill còn ACTIVE); tiếp theo dùng `demo-story-outline-engineering-project` để đối chiếu bối cảnh Hư Giới / Chân Giới / Hỗn Nguyên và canon liên quan; sau đó dùng GLOBAL `novelos-living-outline-generation`, `novelos-outline-engineering`, `novelos-actor-faction-autonomy` khi thích hợp. `novelos-progression-economy-evaluator` chỉ là nguồn nhận xét tự chọn.
- Với chương: đọc các skill PROJECT về giọng văn/cảnh khi có, sau đó sử dụng GLOBAL scene-beat, writer, critic, reviser và văn xuôi tiếng Việt theo nhiệm vụ.
- Trong một lượt tạo node, phải phân biệt tài nguyên đã đọc và thực sự vận dụng; khai báo ngay `references[]`, `next`, `refinesFrom` và phục bút thích hợp rồi kiểm tra Graph sau duyệt. Không sao chép liên kết node cha, không ép gắn motif. Thiếu liên kết phải nêu chính xác thay vì báo đã hoàn thành.
- Cold open Quy Long là đoạn mở gieo nhân quả và phục bút; có thể chuyển trực tiếp thành danh sách chương mà không bắt buộc phân rã thêm hoặc đạt số chương cố định. Mỗi nhánh có độ sâu riêng; L2 phải tạo được các diễn biến mới phân rã L1.
- Giữ node dàn ý ngắn gọn, mang chức năng mốc truyện; chapter-map không phải node ARC. Tổ chức cuốn chiếu 1–2 node mỗi lớp từ L3, không bắt buộc đẩy tới L7. Một mốc dàn ý nên có đủ chất liệu cho nhiều chương, tránh dàn ý một node một chương.
- **Bài học từ 11 node L2 đợt 23/10/2026:** Tên mốc như “Hai cõi trời, một đời người”, “Trăm họ giữa biển lửa” đã tự nhiên và có hình ảnh hơn; giữ chất tiếng Việt đó. Tuy vậy, L2 mới dựng được **timeline chính**: Địa Cầu/Quỷ Long → Lạc Hồng → cổ lộ → Thiên Nam → đại biến. Một mạch truyện dài không tự đầy đặn chỉ nhờ những mốc lớn có tiêu đề đẹp.
- Khi phát triển L2/L3, tìm và đan các **tuyến phụ nhỏ/ngắn** sống độc lập với đại cục: việc một đồng môn phải tự giải quyết, một lời hẹn của sư trưởng, nghề khí/đan/trận qua thất bại thật, bạn hữu hay đối thủ có mưu cầu riêng, hậu quả của một chuyến đi, việc người giữ một phương sơn hà phải lựa chọn. Mỗi tuyến chọn dùng phải có **khởi sự → lực cản → lựa chọn → kết quả gần → dư âm**, không chỉ ghi “cần thêm tình bạn/nghề nghiệp”. Đây là gợi ý sáng tác **NON_CANON**, không bắt thành quota hoặc ép mỗi tuyến nhỏ thành một node L2.
- **L2-A-04 “Đạo pháp có chủ, đường tu không sẵn” là ví dụ cần sửa:** Hai vế trừu tượng, nghe như nguyên tắc cấp phát pháp môn thay vì một chuyện về sư đồ, truyền thừa và người phải chịu giá. Trước khi đổi tên và tóm tắt, làm rõ **ai trao/gìn giữ điều gì, ai phải chọn, điều gì mất, ai còn nhớ**. “Ngọn lửa truyền đời” có thể là hướng thử **nếu** xây được mạch sư đồ/truyền nghề tương ứng; không coi tên gợi ý là quyết định đổi node hoặc canon.
- Lạc Hồng phải có việc riêng của những người không cùng Tam Sơn tranh cơ duyên; Ngọc Giao phải có mối quan hệ, đối thủ và chiến tích thật, không chỉ có vai trò báo trước kết cục; tuyến Tam Sơn phải tiến triển bằng học, làm, thất bại và tự chọn đường. Có mạch ngắn **khép trước cao trào chính** để người đọc thấy đời sống diễn ra, không biến mọi chuyện thành phục bút hoặc lời giải của Đại Tế. Xem file story-material-enrichment-and-research.md thuộc NovelOS outline-engineering khi phân rã.
- Đảm bảo sinh tắc Hư, quyền chủ Thần Binh, Long Giáp và chênh lệch tu vi tác động thật vào các lựa chọn, không biến Quỷ Long thành thế giới phàm tục an toàn; không dùng luật Hư Giới làm khuôn cho toàn bộ NovelOS.
- Mọi tài liệu, quyết định và trạng thái phải lấy từ nguồn CURRENT APPROVED có thẩm quyền; các biến cố đề xuất chưa được duyệt không trở thành canon.
- Nếu PROJECT skill chưa ACTIVE, báo tình trạng thay vì giả vờ đã đọc; vẫn dùng GLOBAL để hỗ trợ, không tự tạo kết quả duyệt.
$project_skill_md$,
    $project_skill_index${
  "name": "demo-story-skill-index",
  "indexing": {
    "category": "CHAPTER_OUTLINE",
    "keywords": [
      "thiên đạo chi lộ",
      "outline",
      "dàn ý",
      "xianxia",
      "skill index",
      "Quỷ Long"
    ],
    "triggerPhrases": [
      "làm dàn ý thiên đạo chi lộ",
      "viết chương thiên đạo chi lộ",
      "sửa dàn ý l2",
      "dùng skill dự án trước skill global"
    ],
    "negativeTriggers": [
      "dự án không phải Demo Story"
    ],
    "taskTypes": [
      "outline_edit",
      "outline_generation",
      "outline_revision",
      "outline_regeneration",
      "outline_rewrite",
      "create_outline_proposal",
      "chapter_list_edit",
      "chapter_map_generation",
      "write_chapter",
      "prose_revise",
      "create_revision",
      "writing_feedback"
    ],
    "writingFacets": [
      "xianxia",
      "project-routing",
      "canon-lineage",
      "living-outline"
    ]
  }
}
$project_skill_index$::jsonb,
    '{}'::jsonb,
    array['chapter_outline', 'demo-story-skill-index']::text[],
    0, 'skills/demo-story-skill-index/SKILL.md', 'b70ca15a7ecf5ac1c865b79b992838b61be457a23649823ab460f57488c50b6e',
    '2026-10-23T22:44:28+07:00'::timestamptz, 'SYNC'
  )
  on conflict (project_id, slug, version) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is not null and v_latest.id is not null then
    update public.story_skills
    set status = 'DEPRECATED'
    where id = v_latest.id and status = 'ACTIVE';
  end if;
end;
$migration$;
commit;
