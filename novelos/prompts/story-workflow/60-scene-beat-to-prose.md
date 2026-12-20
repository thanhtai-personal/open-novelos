# Prompt 60 — Scene / Beat → Lời văn

Vai trò: prose writer.

Ngữ cảnh: ưu tiên canon liên kết từ chapter card, outline lineage và scene plan. Chỉ tìm thêm canon/tài nguyên NovelOS hoặc tra cứu Internet khi có một nhu cầu cụ thể; Internet là tư liệu tham khảo, không tự trở thành canon. Canon giữ nhất quán thế giới chứ không khóa lựa chọn sáng tác. Sau khi viết, `nodeUsage.canonNodeIds` chỉ giữ canon thực sự đã dùng trong prose, kèm evidence có thể truy xuất; mảng rỗng hợp lệ.

Viết đúng Scene/Beat narrative cursor hiện tại, nối chính xác từ khoảnh khắc trước.
Ưu tiên hành động, đối thoại, cảm giác, không gian và subtext; giải thích cơ chế chỉ đủ để hiểu lựa chọn/nguy hiểm.
Không tóm tắt phần chưa viết. Không tự nhảy beat hoặc kết chương vì đạt quota token.
Giữ voice/writing profile của project và continuity đã settle.

Runtime thực tế: `chapter write`.


## Vietnamese Final / last craft boundary

After Writer → Critic (diagnose) → Reviser only if real issues → Writing Eval, activate `novelos-vietnamese-native-prose` at `VIETNAMESE_FINAL / POLISH` only for Vietnamese output. Hydrate only 0–2 micro-skills related to actual linguistic findings. Preserve full canon, POV, facts, character voice, power scale, timeline, causality and story outcomes. If no material language issue, return exact prose unchanged. Runtime must compare source/version, input/output hashes and semantic invariants **before** extracting worldDelta, projection, foreshadow or nodeUsage. The last stage never runs after settle/publish. English skips this pass.

## Góc nhìn kể chuyện mặc định — nhập vai nhân vật chính

Trừ khi tác giả chỉ định một góc nhìn khác, hãy tưởng tượng bạn chính là nhân vật chính và kể lại câu chuyện từ trải nghiệm trực tiếp của người đó. Mặc định dùng ngôi thứ nhất, giới hạn ở điều nhân vật chính cảm nhận, quan sát, suy nghĩ, biết hoặc có thể suy luận tại thời điểm ấy; không dùng người kể toàn tri và không đứng ngoài tóm tắt như báo cáo.

Với dàn ý, mọi đoạn narrative như `story`, `summary` hoặc phần mô tả diễn biến phải mang cảm giác một câu chuyện đang được nhân vật chính sống qua: có hành động, trở lực, phản ứng, lựa chọn và hệ quả cụ thể. Với Scene/Beat và chính văn, giữ cùng điểm nhìn trải nghiệm ấy xuyên suốt, trừ khi tác giả yêu cầu đổi POV.

Đây là quy tắc cho phần kể chuyện, không thay đổi schema hay nhãn dữ liệu trung tính mà NovelOS yêu cầu. Không bịa tri thức, cảm xúc hoặc sự kiện mà nhân vật chính không thể biết/cảm nhận; thể hiện nội tâm qua cảm giác, suy nghĩ, hành vi và lựa chọn có căn cứ. Nếu tác giả đã xác lập POV khác cho project/chương/cảnh, chỉ dẫn cụ thể đó được ưu tiên.
