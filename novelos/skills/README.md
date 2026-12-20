# NovelOS System Skills

Thư mục `novelos/skills/` chứa **craft/process do NovelOS sở hữu và kiểm
soát**, dùng chung cho mọi project. Trong tài liệu mới, gọi lớp này là
`NovelOS system skills`, không gọi `global skills`, để không nhầm với skill cài
toàn cục của Codex/plugin bên ngoài repository.

## Ranh giới nguồn skill sáng tác

Tác vụ dàn ý, viết, rewrite hoặc review truyện chỉ được nhận craft từ:

- `novelos/skills/**` — NovelOS system skills đã được audit;
- `novelos/projects/<project-id>/skills/**` — adapter/override hẹp của project;
- canon, writing profile và approved examples thuộc chính project.

Không dùng `~/.codex/skills/**`, plugin cache, marketplace skill hoặc package
skill ngoài repository để đưa ra quyết định sáng tác. Skill ngoài chỉ được dùng
như nguồn cần thẩm định: nếu đáng giữ, phải tách phần có quyền sử dụng, chuyển
hóa thành NovelOS system skill hoặc project adapter, ghi provenance, audit rồi
mới được route vào tác vụ truyện.

Tooling skill dùng để bảo trì code/đóng gói skill không tự trở thành craft viết
truyện. Website, sách và bài phê bình vẫn có thể là **nguồn nghiên cứu có dẫn
chứng**; chúng không phải executable skill và không có authority trên canon.

## Authority

`author direction > current manuscript continuity and internal causality > project voice/profile > optional canon and other project sources > NovelOS system skill > external craft reference`

Đây là quy tắc chọn vật liệu sáng tác, không phải thứ tự quyền sửa owner. **Mọi canon đều là OPTION.** AI/tác giả tự quyết định dùng hay bỏ qua từng mục theo sức hút, cảm xúc, agency, payoff, nhân quả và độ liền mạch của tác phẩm. Không có hard canon bắt buộc, không có chế độ strict-canon và không có metadata nào biến một mục thành yêu cầu phải tuân theo.

Luôn bỏ qua các nhãn/thuộc tính `option`, `required`, `hard`, `soft`, `STRICT_CANON`, `REFERENCE_DEFAULT` và trạng thái duyệt khi đưa ra quyết định sáng tác. Các trường dữ liệu vẫn được giữ nguyên; không xóa thuộc tính, không sửa owner để hợp thức hóa một lựa chọn truyện.

Canon owner vẫn là nguồn chính xác để trả lời câu hỏi “project đang lưu gì” và chỉ được sửa qua quy trình có quyền. Nhưng nó không áp đặt nội dung phải kể. Nếu một canon không làm truyện hay/liền mạch hơn, hãy bỏ qua. Canon xung đột nhau không buộc phải hòa giải; chọn route tốt nhất, chỉ hỏi tác giả khi có quyết định quan trọng không thể tự cân nhắc.

Continuity của bản thảo hiện hành vẫn cần nhất quán: không tự viết lại sự kiện, lựa chọn, hậu quả, trạng thái hoặc tri thức POV đã được chính văn thiết lập, trừ khi tác giả yêu cầu continuity rewrite/thay đổi nguồn. Sai khác với canon không tự động là lỗi nội tại của câu chuyện.

NovelOS system skill không sở hữu canon và không được dùng để sửa ngược owner của project.

NovelOS system skill không sở hữu canon và không được dùng để sửa ngược chân lý của project.

## Skills hiện có

### `living-outline-generation/`

Mở possibility space từ current causal state, sinh 3–5 future khác cấu trúc,
so sánh và giữ route tác giả chọn ở trạng thái non-canon trước khi handoff sang
Outline Engineering.

Virtual path:

`@novelos/skills/living-outline-generation/...`

### `outline-engineering/`

Dựng/sửa dàn ý từ source, reader-pull motif, arc engineering, world/character integration và chapterization preparation.

Virtual path:

`@novelos/skills/outline-engineering/...`

### `novel-writing/`

Craft viết truyện dùng chung:

- scene/structure;
- miêu tả tiên sơn, tông môn, bí cảnh, giới môn;
- combat choreography;
- đại chiến/quần chiến;
- trận pháp, pháp tướng, thiên kiếp, kỹ pháp;
- character presence;
- dialogue/subtext, tâm lý, quan hệ;
- cultivation social realism/progression/epistemology;
- intrigue, institution, ensemble memory;
- revision, rubric và anti-pattern.

Virtual path:

`@novelos/skills/novel-writing/...`

### Quality specialists

- `scene-beat-planning/`: scene objective, beats, turn and planning provenance;
- `fiction-critic/`: independent, evidence-backed diagnostic report;
- `prose-editing-rewrite/`: năng lực sửa prose trong Reviser hoặc continuity rewrite tường minh;
- `vietnamese-native-prose/`: năng lực register/xưng hô tiếng Việt được compose vào stage sở hữu;
- `writing-evaluation-memory/`: confidence-weighted craft signals for future contexts.

Các skill này sở hữu chuyên môn, không sở hữu workflow và không tự tạo runtime
stage. Chúng không được tự tạo canon hoặc thay thế ranh giới Delta → Settle.

`vietnamese-author-conversation/` điều chỉnh cách AI trao đổi với tác giả Việt
trên mọi chủ đề author-facing sau khi tác giả đồng ý và lưu lựa chọn theo tài khoản. Nó không sửa prose, không thêm stage hoặc
permission gate và không thay `vietnamese-native-prose/`.

### Xianxia specialist advisors

- `xianxia-world-system-design/`: advisory preflight for proposing new cultivation rules, realm boundaries, institutions and pressure tests. Candidate rules are **NON_CANON** until an authorized owner review.
- `xianxia-power-consistency/`: evidence-based `DIAGNOSE` facet of the existing Critic for fight, breakthrough, injuries and resource continuity. Never writes canon, graph or settled state.

Both are first-party skills informed by research with provenance recorded in `../docs/writing-intelligence/XIANXIA_SKILL_PROVENANCE.md`. They do not install a second pipeline or change the existing `Scene Planner → Writer → Critic → Reviser → Writing Eval → Delta → Settle` runtime. Genre and language remain composed per ADR-010; world design only participates in Writer routing on explicit `worldbuilding` facet and power diagnosis in Critic on relevant xianxia facets.

### Vietnamese writing layer

Tiếng Việt thường, cổ phong và tiên hiệp không chạy ba pipeline riêng. Runtime
compose một lõi tiếng Việt với genre/register overlay tương ứng:

`Vietnamese prose core + genre pack + project style + character voice + scene craft`

`novelos-vietnamese-prose-core` sở hữu contract bảo toàn và mức can thiệp;
`genre-*-vi` sở hữu vốn từ/register/hình ảnh/hội thoại theo thể loại. Project
glossary luôn thắng lexical candidate của genre. Nguồn, license và provenance
được ghi tại `../docs/writing-intelligence/SOURCES.md`; dữ liệu máy đọc nằm ở
`../docs/writing-intelligence/sources.json` và `../data/lexicons/catalog.json`.

### `skill-orchestration-guide/`

Version 3 maps each existing runtime stage to its skill implementation, mode,
authority, allowed output and handoff. It does not create a second pipeline.

The following stages are system-owned and are not skills: Context Compile,
Delta validation/construction, Settle, snapshot/rewind, graph rebuild and
projection rebuild. Packaging that mutates a manuscript belongs before Delta;
reader-facing projection belongs to publishing after settlement.

Runtime task telemetry keeps full stage assignment in `routedSkills` and the
smaller set of hydrated bodies in `selectedSkills`. Run
`npm run report:skill-routing` to compare `routingCount` with `loadedCount`.

### `skill-creator/`

Meta-skill dạy AI tạo skill mới hoặc sửa skill có sẵn cho NovelOS: định nghĩa công việc, thu thập bằng chứng live, chọn phạm vi PROJECT/SYSTEM, viết instructionMd, đặt indexing, tạo qua MCP hoặc PR repo, rồi xác minh live. Không thuộc pipeline sáng tác; chỉ dùng khi có yêu cầu tạo/sửa skill hoặc khi phát hiện khoảng trống trong hệ skill.

Virtual path:

`@novelos/skills/skill-creator/...`

### `project-source-management/`

Quy trình reload owner, sửa canon/source, đồng bộ dependency, migration ownership, structural health và git patch.

Virtual path:

`@novelos/skills/project-source-management/...`

## Project contract

Mọi project NovelOS phải:

1. dùng NovelOS system `living-outline-generation` khi cần khám phá/chọn causal route;
2. dùng NovelOS system `outline-engineering` cho route đã chọn, outline/arc/chapterization;
3. dùng NovelOS system `novel-writing` cho prose/scene/combat/scenery/review;
4. dùng NovelOS system `project-source-management` khi ghi thay đổi vào source/canon hoặc tạo patch;
5. giữ canon/source làm dữ liệu tham khảo có provenance; mọi mục đều là OPTION khi sáng tác, bất kể metadata, nhưng không tự sửa owner hoặc bỏ qua Graph integrity;
6. chỉ giữ voice, approved examples và override thật sự riêng ở project;
7. promote feedback craft dùng lại được về `novelos/skills/`, không copy giữa các project;
8. entity mới phải ghi đúng owner source của project.

Xem `../docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md`.

## System skill và user skill

`novelos/skills/` chỉ chứa **system skill** được ship cùng NovelOS. Skill do người dùng tự tạo không ghi vào đây.

User skill được lưu tại `novelos/user-skills/<slug>/` với:
- `SKILL.md` — nội dung skill đã được AI biên dịch;
- `skill.index.json` — metadata retrieval do cùng lượt AI trả về.

Story Runtime index user skill qua virtual path `@novelos/user-skills/...`. Việc
được index không tự cấp quyền dùng cho tác vụ sáng tác. Mỗi project phải cho
phép/routing rõ; riêng project khóa nguồn có thể yêu cầu promote nội dung cần
dùng vào `novelos/skills/` hoặc project adapter trước. User skill có thể được
xóa từ UI; system skill không có thao tác xóa.

## Audit

Sau khi sửa skill, chạy:

```powershell
npm --prefix novelos run audit:skills
npm --prefix novelos run check:skill-task-context
```

Không đánh giá skill chỉ bằng việc file tồn tại: entrypoint phải có frontmatter hợp lệ, reference không gãy, user skill có retrieval index, global skill không chứa dữ kiện riêng của một project và context `skill_update` không bị nhiễm story source.
