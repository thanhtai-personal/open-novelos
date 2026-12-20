import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(here,'../..');
const skillsRoot=path.join(appRoot,'skills');

const genres={
  xianxia:{label:'Tiên hiệp',register:'neutral-classical',lexicon:['tu luyện','linh lực','cảnh giới','tông môn','pháp bảo','kiếm ý'],pronouns:['ta/ngươi','vãn bối/tiền bối','đệ tử/sư phụ'],imagery:['mây','núi','chuông','trúc','linh quang'],verbs:['vận khí','kết ấn','ngự kiếm','phá cảnh'],dialogue:['Kính mà không rườm lễ.','Phân biệt đồng môn, trưởng bối và đối địch.'],cliches:['một tia dị sắc lóe qua','uy áp khủng bố','đồng tử co rút'],avoid:['lạm dụng bạch y và trăng lạnh','biến chiến đấu thành bảng chỉ số'],bad:'Hắn đạm mạc nhìn nàng, trong con ngươi lóe lên một tia dị sắc.',good:'Hắn nhìn nàng lâu hơn một nhịp. Ánh mắt thoáng đổi.',direction:'Giữ sắc thái tu tiên nhưng thay câu convert bằng nhịp Việt tự nhiên.'},
  wuxia:{label:'Kiếm hiệp',register:'classical-light',lexicon:['giang hồ','võ lâm','nội lực','khinh công','môn phái','tiêu cục'],pronouns:['tại hạ/các hạ','vãn bối/tiền bối','huynh/đệ'],imagery:['quán rượu','đường quan','mưa bụi','kiếm quang','dấu chân'],verbs:['xuất kiếm','điểm huyệt','lướt','đỡ','triệt chiêu'],dialogue:['Lời ngắn, trọng danh dự và vị thế.','Không đồng nhất mọi nhân vật thành khẩu khí cổ.'],cliches:['kiếm quang như điện','cười dài một tiếng','chắp tay nói'],avoid:['võ công vô trọng lượng','mọi người đều xưng tại hạ'],bad:'Y cười dài một tiếng rồi thi triển tuyệt thế khinh công bay đi.',good:'Y bật cười, mũi chân điểm lan can rồi lướt qua mái ngói.',direction:'Làm rõ động tác võ học và giảm công thức giang hồ.'},
  classical:{label:'Cổ phong',register:'classical',lexicon:['canh giờ','thư phòng','đình viện','thiếp mời','gia quy','lễ chế'],pronouns:['ta/ngươi','thiếp/chàng','thần/bệ hạ'],imagery:['đèn dầu','mành trúc','mưa hiên','mực tàu','hương trà'],verbs:['vén','khép','châm','nghiêng','dừng bút'],dialogue:['Chọn mức light, classical hoặc archaic theo cảnh.','Ưu tiên dễ hiểu trước từ cổ hiếm.'],cliches:['dung nhan tuyệt thế','mắt phượng mày ngài','cười mà không nói'],avoid:['nhồi Hán-Việt','cổ hóa mọi lời kể'],bad:'Nàng sở hữu dung nhan khuynh quốc khuynh thành, khí chất thanh lãnh.',good:'Nàng đặt chén trà xuống. Cả gian phòng tự nhiên lặng đi.',direction:'Tạo không khí cổ bằng vật dụng, phép tắc và nhịp thay vì mỹ từ.'},
  historical:{label:'Lịch sử',register:'formal-period',lexicon:['niên hiệu','quan lại','điền hộ','quân dịch','sắc lệnh','thuế khóa'],pronouns:['thần/bệ hạ','hạ quan/đại nhân','con/thầy'],imagery:['công đường','thành quách','đồng ruộng','ấn tín','trạm dịch'],verbs:['ban chiếu','trưng thu','đóng ấn','điều quân','chầu'],dialogue:['Xưng hô theo thiết chế và giai tầng đã chọn.','Đánh dấu chỗ chưa chắc sử liệu.'],cliches:['bánh xe lịch sử','thời loạn xuất anh hùng','thiên mệnh đã định'],avoid:['trộn triều đại','hiện đại hóa tư duy vô căn cứ'],bad:'Vị quan tối ưu hóa network trạm dịch của triều đình.',good:'Vị quan cho đổi ngựa ở từng trạm, rút ngắn hành trình công văn.',direction:'Dùng hành động và thiết chế đúng thời thay thuật ngữ hiện đại.'},
  'palace-intrigue':{label:'Cung đấu',register:'formal-classical',lexicon:['nội đình','phi tần','cung nhân','thỉnh an','ban thưởng','cấm túc'],pronouns:['thần thiếp/bệ hạ','nô tỳ/nương nương','bổn cung/ngươi'],imagery:['rèm châu','lò hương','ngự hoa viên','trâm cài','chén thuốc'],verbs:['thỉnh an','ban','triệu','lui','dò xét'],dialogue:['Lời ngoài lễ phép, ý ngầm nằm ở quyền lợi.','Xưng hô đổi theo công khai hoặc riêng tư.'],cliches:['nụ cười không chạm đáy mắt','mượn đao giết người','thâm cung như biển'],avoid:['âm mưu không có hậu quả','mọi nữ nhân cùng một giọng'],bad:'Nàng cười lạnh, biết đối phương chắc chắn đang bày âm mưu.',good:'Nàng nhận chén trà nhưng không uống. Tên người dâng trà được hỏi lại hai lần.',direction:'Đưa nghi kỵ vào nghi lễ và lựa chọn có thể quan sát.'},
  fantasy:{label:'Huyền huyễn / Fantasy',register:'neutral-literary',lexicon:['ma lực','khế ước','huyết mạch','phù văn','thánh điện','dị giới'],pronouns:['tôi/anh','ta/ngươi','thần/bệ hạ'],imagery:['rừng cổ','tháp đá','tinh tú','rồng','phù văn'],verbs:['triệu hồi','niệm chú','khắc','giải ấn','biến hóa'],dialogue:['Khóa mode eastern hoặc western trước khi chọn thuật ngữ.','Tên riêng và hệ phép thuật phải theo project glossary.'],cliches:['ma lực cuộn trào','định mệnh được chọn','bóng tối thức tỉnh'],avoid:['trộn thuật ngữ Đông Tây vô chủ ý','phép thuật giải quyết mọi giá phải trả'],bad:'Mana trong đan điền của hắn bắt đầu circulate dữ dội.',good:'Ma lực dồn về lõi khế ước, làm những đường phù văn nóng rực.',direction:'Chọn một hệ thuật ngữ nhất quán và mô tả cơ chế bằng tiếng Việt.'},
  urban:{label:'Đô thị',register:'colloquial-neutral',lexicon:['chung cư','văn phòng','ngõ','ca làm','tin nhắn','kẹt xe'],pronouns:['tôi/anh/chị','mình/cậu','tao/mày khi profile cho phép'],imagery:['đèn đường','thang máy','quán cà phê','mưa kính','biển quảng cáo'],verbs:['chen','lách','quẹt thẻ','nhắn','tấp vào'],dialogue:['Ưu tiên khẩu ngữ tự nhiên và khác biệt thế hệ.','Tiếng Anh chỉ giữ khi môi trường nhân vật thực sự dùng.'],cliches:['thành phố không ngủ','dòng người hối hả','sếp tổng lạnh lùng'],avoid:['quảng cáo nhãn hiệu','nhân vật nói như status mạng'],bad:'Cô tiến hành việc check điện thoại của mình một cách vô thức.',good:'Cô lại mở điện thoại. Màn hình vẫn không có tin nhắn mới.',direction:'Bỏ cấu trúc dịch và dùng động tác đô thị cụ thể.'},
  romance:{label:'Ngôn tình / Romance',register:'intimate-neutral',lexicon:['rung động','tin cậy','khoảng cách','hẹn hò','chia tay','hòa giải'],pronouns:['anh/em','mình/cậu','tôi/cô'],imagery:['bàn tay','khoảng ghế','tin nhắn chưa gửi','mưa cửa sổ','ánh đèn bếp'],verbs:['chạm','né','ngập ngừng','đợi','giữ lại'],dialogue:['Để điều chưa nói hiện qua lựa chọn và im lặng.','Voice profile thắng công thức ngôn tình.'],cliches:['tim hẫng một nhịp','má nóng lên','ánh mắt sâu như biển'],avoid:['đồng nhất kiểm soát với yêu','thay cảm xúc bằng phản ứng cơ thể lặp'],bad:'Tim cô hẫng một nhịp khi ánh mắt sâu như biển của anh khóa chặt lấy mình.',good:'Cô quên mất câu định nói. Anh vẫn chờ, không thúc.',direction:'Biểu đạt sức căng tình cảm bằng hành vi và khoảng dừng.'},
  mystery:{label:'Trinh thám',register:'precise-neutral',lexicon:['hiện trường','lời khai','chứng cứ','động cơ','ngoại phạm','dấu vết'],pronouns:['tôi/anh/chị','điều tra viên/nhân chứng'],imagery:['vết bẩn','đồng hồ','cửa khóa','bản đồ','ánh đèn khám nghiệm'],verbs:['đối chiếu','khoanh vùng','lật lại','ghi nhận','suy luận'],dialogue:['Câu hỏi phải có mục đích và phản ứng phải có giá trị.','Không để người kể xác nhận kết luận trước chứng cứ.'],cliches:['sự thật gây sốc','hung thủ không ai ngờ','mọi thứ đã rõ'],avoid:['giấu dữ kiện POV đã thấy','suy luận nhảy cóc'],bad:'Trực giác mách bảo anh rằng người quản gia chính là hung thủ.',good:'Người quản gia nhớ đúng tiếng chuông, nhưng lại nhầm giờ chiếc đồng hồ đã ngừng.',direction:'Thay trực giác vô căn cứ bằng mâu thuẫn chứng cứ có thể kiểm tra.'},
  horror:{label:'Kinh dị',register:'restrained-sensory',lexicon:['dấu tích','ám ảnh','dị vật','tiếng động','bóng tối','cấm kỵ'],pronouns:['tôi/anh/chị','ta/ngươi theo era'],imagery:['hành lang','vết ẩm','gương','tiếng gõ','mùi kim loại'],verbs:['rón rén','khựng','rỉ','cào','nín thở'],dialogue:['Giữ khoảng trống và thông tin lệch nhau.','Không giải thích nỗi sợ ngay khi nó xuất hiện.'],cliches:['máu đông cứng','lạnh sống lưng','da đầu tê dại'],avoid:['hù dọa liên tục','tính từ ghê rợn thay cho chi tiết'],bad:'Một cảm giác kinh hoàng khủng khiếp khiến máu cô đông cứng.',good:'Tiếng gõ dừng lại khi cô nín thở. Nó tiếp tục ngay sau lưng.',direction:'Tạo bất an từ quy luật cảm giác bị phá vỡ.'},
  military:{label:'Quân sự',register:'concise-technical',lexicon:['đội hình','hỏa lực','tiếp vận','trinh sát','mệnh lệnh','thương vong'],pronouns:['tôi/đồng chí','cấp bậc/họ tên'],imagery:['bản đồ tác chiến','chiến hào','bụi','đèn tín hiệu','đường tiếp tế'],verbs:['triển khai','yểm trợ','cơ động','khóa mục tiêu','rút lui'],dialogue:['Mệnh lệnh ngắn; báo cáo phân biệt dữ kiện và ước đoán.','Cấp bậc không xóa giọng cá nhân.'],cliches:['mưa bom bão đạn','chiến đấu đến hơi thở cuối','tinh thần thép'],avoid:['vũ khí như đồ trang trí','chiến thuật không chịu hậu cần'],bad:'Chỉ huy hét lớn rằng mọi người hãy tấn công bằng toàn bộ sức mạnh.',good:'“Tổ hai ghìm sườn trái. Tổ một theo tôi qua rãnh.”',direction:'Chuyển khẩu hiệu chung thành mệnh lệnh có vị trí và mục tiêu.'},
  apocalypse:{label:'Tận thế',register:'concise-neutral',lexicon:['khu an toàn','vật tư','nhiễm bệnh','điểm trú','đội tuần tra','khẩu phần'],pronouns:['tôi/anh/chị','đội trưởng/thành viên'],imagery:['cửa cuốn','bồn nước','đèn pin','đường bỏ hoang','máy phát'],verbs:['lục soát','gia cố','chia khẩu phần','ẩn nấp','di tản'],dialogue:['Áp lực nguồn lực phải hiện trong lựa chọn.','Niềm tin thay đổi cách xưng hô và chia sẻ thông tin.'],cliches:['nhân tính đáng sợ hơn quái vật','thế giới đã kết thúc','kẻ mạnh sống sót'],avoid:['vật tư vô hạn','nguy hiểm biến mất sau cảnh'],bad:'Trong tận thế tàn khốc này, chỉ có cường giả mới xứng đáng sinh tồn.',good:'Cô gạch tên hộp thuốc cuối cùng khỏi sổ. Không ai hỏi người bị sốt sẽ dùng gì ngày mai.',direction:'Biến khẩu hiệu sinh tồn thành chi phí cụ thể.'},
  'sci-fi':{label:'Khoa học viễn tưởng',register:'technical-clear',lexicon:['quỹ đạo','mô-đun','giao thức','sinh quyển','tín hiệu','trí tuệ nhân tạo'],pronouns:['tôi/anh/chị','chức danh nhiệm vụ'],imagery:['cửa khí','màn quan sát','đèn cảnh báo','vành hành tinh','nhiễu tín hiệu'],verbs:['hiệu chỉnh','mô phỏng','đồng bộ','giải mã','cô lập'],dialogue:['Thuật ngữ phải phục vụ quyết định trong cảnh.','Giải thích theo mức hiểu của POV.'],cliches:['công nghệ vượt ngoài hiểu biết','tia sáng chói lòa','AI bỗng có cảm xúc'],avoid:['technobabble không có hệ quả','dùng tiếng Anh khi có từ Việt rõ'],bad:'Cô reroute power qua secondary buffer để optimize output.',good:'Cô chuyển nguồn sang bộ tích điện phụ, chấp nhận tắt khoang quan sát.',direction:'Dịch thao tác sang tiếng Việt và giữ trade-off kỹ thuật.'},
  cyberpunk:{label:'Cyberpunk',register:'street-technical',lexicon:['siêu đô thị','cấy ghép','tập đoàn','lưới dữ liệu','chợ đen','danh tính số'],pronouns:['tôi/cậu','tao/mày theo voice','mã hiệu'],imagery:['mưa neon','dây cáp','camera','biển quảng cáo','da tổng hợp'],verbs:['xâm nhập','ghi đè','bẻ khóa','cấy','truy vết'],dialogue:['Tách tiếng lóng đường phố và thuật ngữ kỹ thuật.','Tên công nghệ được project glossary bảo vệ.'],cliches:['mưa neon bất tận','tập đoàn toàn năng','hacker thiên tài'],avoid:['trang trí neon không có xung đột quyền lực','tiếng Anh dày đặc'],bad:'Hắn jack-in vào network và bypass toàn bộ security chỉ trong một giây.',good:'Hắn nối cổng gáy vào lưới. Lớp xác thực thứ ba giữ hắn lại lâu hơn dự tính.',direction:'Giữ chất công nghệ nhưng cho thao tác giới hạn và hậu quả.'},
  'game-system':{label:'Game/System',register:'dual-ui-narrative',lexicon:['nhiệm vụ','kỹ năng','thuộc tính','hồi chiêu','phần thưởng','điều kiện'],pronouns:['người chơi/hệ thống','tôi/cậu trong prose'],imagery:['bảng thông báo','ô kỹ năng','vùng bản đồ','dấu cảnh báo','đếm ngược'],verbs:['kích hoạt','mở khóa','nâng cấp','nhận','hủy'],dialogue:['UI text ngắn, chuẩn hóa; prose vẫn tự nhiên.','Không để nhân vật nói như giao diện.'],cliches:['ting nhiệm vụ mới','hệ thống bá đạo','phần thưởng thần cấp'],avoid:['spam bảng trạng thái','con số thay toàn bộ cảm giác'],bad:'Đinh! Người chơi đã trigger quest ẩn siêu cấp vô địch.',good:'[Nhiệm vụ ẩn đã mở: Rời thành trước bình minh.]',direction:'Tách giọng giao diện khỏi lời kể và loại cường điệu rỗng.'},
  'school-youth':{label:'Thanh xuân / Học đường',register:'colloquial-youth',lexicon:['lớp học','câu lạc bộ','bài kiểm tra','sân trường','nhóm chat','kỳ thi'],pronouns:['mình/cậu','tớ/cậu','tao/mày theo quan hệ'],imagery:['bảng phấn','hành lang','ghế đá','áo mưa','tiếng trống'],verbs:['chuyền giấy','né','rủ','đợi','xóa tin nhắn'],dialogue:['Tự nhiên theo tuổi và vùng miền đã định.','Không ép tiếng lóng đang thịnh hành vào mọi câu.'],cliches:['nắng sân trường','thanh xuân rực rỡ','cậu bạn bàn bên lạnh lùng'],avoid:['người lớn thu nhỏ','drama không có đời sống học tập'],bad:'Thanh xuân của cô bỗng trở nên rực rỡ vì nụ cười tỏa nắng của cậu.',good:'Cậu đẩy vở bài tập sang trước tiếng trống. Góc giấy có một dòng: “Câu ba làm sai rồi.”',direction:'Cho tình cảm đi qua chi tiết đời học sinh cụ thể.'},
};

const CONFLICT_ORDER='Chỉ dẫn tác giả > Continuity nội tại của bản thảo > Project Glossary > Character Voice > Scene Requirement > Project Style > Genre Pack > Vietnamese Core > Canon source (tham khảo tùy chọn, chỉ dùng khi hữu ích) > Generic Suggestions.';
// Language micro-skills run only inside VIETNAMESE_FINAL / POLISH; the
// per-entry stage list only selects their task types.
const POLISH_STAGES=['vietnamese_final'];
// Hand-curated entrypoints: the generator keeps their data files in sync but
// never overwrites the authored SKILL.md/index.
const handAuthoredSkillFiles=new Set(['skills/description-atmosphere/SKILL.md','skills/description-atmosphere/skill.index.json','skills/genre-xianxia-vi/SKILL.md','skills/genre-xianxia-vi/skill.index.json']);

const metrics=['natural_vietnamese','genre_fit','character_voice','register_fit','terminology_consistency','translationese_rate','foreign_word_rate','cliche_rate','sentence_variety','dialogue_naturalness','imagery_repetition'];
const benchmarkMetricDirections=Object.fromEntries(metrics.map((metric)=>[
  metric,
  metric.endsWith('_rate')||metric==='imagery_repetition'?'lower_is_better':'higher_is_better',
]));

const lexiconMeanings={
  xianxia:{
    'tu luyện':'rèn luyện thân, tâm hoặc năng lực theo hệ thống sức mạnh của thế giới truyện',
    'linh lực':'năng lượng siêu nhiên vận hành theo quy tắc đã được canon xác lập',
    'cảnh giới':'mốc năng lực hoặc trạng thái tu luyện có điều kiện và giới hạn rõ',
    'tông môn':'tổ chức truyền thừa gồm môn quy, quan hệ thầy trò và nguồn lực chung',
    'pháp bảo':'vật phẩm siêu nhiên có công dụng, điều kiện dùng và giới hạn riêng',
    'kiếm ý':'ý niệm hoặc lĩnh ngộ gắn với kiếm, không đồng nghĩa mọi loại kiếm khí',
  },
  classical:{
    'canh giờ':'đơn vị hoặc mốc thời gian trong bối cảnh tiền hiện đại',
    'thư phòng':'phòng đọc, viết hoặc làm việc của nhân vật trong gia trạch',
    'đình viện':'khoảng sân và kiến trúc sân vườn thuộc một khu nhà',
    'thiếp mời':'văn thư ngắn dùng để mời theo nghi thức của bối cảnh',
    'gia quy':'quy tắc nội bộ chi phối thành viên của một gia đình hoặc dòng họ',
    'lễ chế':'hệ thống nghi lễ và trật tự ứng xử của xã hội được miêu tả',
  },
  apocalypse:{
    'khu an toàn':'địa điểm được bảo vệ tương đối, có ranh giới và điều kiện tiếp nhận',
    'vật tư':'nguồn hàng thiết yếu có số lượng, nơi lưu trữ và tốc độ tiêu hao',
    'nhiễm bệnh':'trạng thái phơi nhiễm hoặc mắc bệnh theo cơ chế của canon',
    'điểm trú':'nơi ẩn náu tạm thời, không mặc nhiên an toàn lâu dài',
    'đội tuần tra':'nhóm chịu trách nhiệm quan sát, cảnh báo và bảo vệ một khu vực',
    'khẩu phần':'phần lương thực hoặc nhu yếu phẩm được phân phối theo định mức',
  },
  mystery:{
    'hiện trường':'không gian liên quan trực tiếp tới sự việc đang được điều tra',
    'lời khai':'thông tin một người cung cấp, cần đối chiếu thay vì mặc nhiên coi là sự thật',
    'chứng cứ':'dữ liệu hoặc vật chứng có thể được kiểm tra và liên hệ với giả thuyết',
    'động cơ':'lý do có thể thúc đẩy hành vi nhưng không tự nó chứng minh thủ phạm',
    'ngoại phạm':'căn cứ cho thấy một người ở nơi khác vào thời điểm liên quan',
    'dấu vết':'chi tiết còn lại có thể quan sát, thu thập hoặc đối chiếu',
  },
};

// Readings verified against ph0ngp/hanviet-pinyin-wordlist at the revision
// recorded in docs/writing-intelligence/sources.json. Meanings and compound
// classifications remain first-party curation.
const hanVietSeed={
  'tu luyện':[
    {character:'修',reading:'tu',pinyin:'*'},
    {character:'練',reading:'luyện',pinyin:'*'},
  ],
  'linh lực':[
    {character:'靈',reading:'linh',pinyin:'*'},
    {character:'力',reading:'lực',pinyin:'*'},
  ],
  'cảnh giới':[
    {character:'境',reading:'cảnh',pinyin:'*'},
    {character:'界',reading:'giới',pinyin:'*'},
  ],
  'tông môn':[
    {character:'宗',reading:'tông',pinyin:'zong1'},
    {character:'門',reading:'môn',pinyin:'*'},
  ],
  'pháp bảo':[
    {character:'法',reading:'pháp',pinyin:'*'},
    {character:'寶',reading:'bảo',pinyin:'bao3'},
  ],
  'kiếm ý':[
    {character:'劍',reading:'kiếm',pinyin:'*'},
    {character:'意',reading:'ý',pinyin:'yi4'},
  ],
};

const languageSkills=[
  ['novelos-vietnamese-prose-core','Lõi văn xuôi tiếng Việt tự nhiên cho bước VIETNAMESE_FINAL / POLISH.','writing-rule',['tiếng Việt','văn xuôi','nhịp câu'],['writer','critic','reviser'],`Giữ cú pháp tiếng Việt tự nhiên, liên kết đoạn, nhịp đọc và sắc thái hội thoại. Giảm lặp chủ ngữ, cấu trúc dịch, văn giải thích và trạng từ thừa. Không chọn thể loại, thêm worldbuilding, đổi voice profile, canon, sự kiện, POV hay outcome.`],
  ['novelos-vietnamese-word-choice','Chọn từ theo nghĩa, sắc thái, register, thời đại, nhân vật và độ lặp.','writing-craft',['word choice','từ vựng','Hán-Việt'],['writer','reviser'],`Đánh giá từ theo nghĩa, sắc thái, register, thời đại, genre, người nói, cảnh và tần suất. Dùng thang L0 khẩu ngữ đến L5 thuật ngữ genre; cấp cao hơn không mặc nhiên hay hơn. Project glossary luôn thắng đề xuất generic.`],
  ['novelos-translationese-cleaner-vi','Phát hiện và sửa văn dịch Anh/Trung hoặc văn convert mà không phá semantics.','writing-anti-pattern',['translationese','văn convert','dịch máy'],['critic','reviser'],`Báo pattern kèm bằng chứng; chỉ sửa cách nói khi finding rõ, giữ semantic events và character voice. Các cụm “không khỏi”, “bất quá”, “một tia lóe qua” chỉ chịu penalty theo ngữ cảnh, không bị cấm tuyệt đối.`],
  ['novelos-vietnamese-addressing','Chọn xưng hô tiếng Việt theo quan hệ, vị thế, cảm xúc, công khai và thời đại.','writing-craft',['xưng hô','đại từ','quan hệ'],['writer','critic','reviser'],`Input gồm speaker, listener, tuổi, vai vế, thân tộc, quan hệ, cảm xúc, public/private, genre và era. Output self pronoun, listener pronoun, title, allowed alternates và forbidden alternates. Không đổi cặp xưng hô vô cớ.`],
  ['novelos-foreign-word-auditor-vi','Phân loại từ ngoại ngữ trước khi giữ, Việt hóa hoặc giải nghĩa.','writing-anti-pattern',['foreign word','tiếng Anh','Việt hóa'],['critic','reviser'],`Phân loại KEEP, LOCALIZE, GLOSS, WORLD_TERM, CHARACTER_SPEECH hoặc TECHNICAL_REQUIRED. Không tự thay line, route, node, buffer, manifest, network hay thuật ngữ tương tự khi project glossary và context chưa xác định nghĩa.`],
  ['novelos-prose-rhythm-vi','Điều tiết nhịp câu và đoạn tiếng Việt theo áp lực cảnh.','writing-craft',['nhịp câu','cadence','prose rhythm'],['writer','critic','reviser'],`So sánh độ dài, điểm ngắt và lực cuối câu; tránh đều nhịp. Cảnh gấp ưu tiên động từ và câu gọn, cảnh lắng cho phép khoảng thở nhưng không kéo dài bằng giải thích.`],
  ['novelos-verb-precision-vi','Tăng độ chính xác của động từ thay vì chồng tính từ và trạng từ.','writing-craft',['động từ','verb precision','miêu tả'],['writer','reviser'],`Chọn động từ theo hướng, tốc độ, lực, ý định và góc nhìn. Không biến danh sách đồng nghĩa thành thay thế cơ học; collocation, voice và không gian cảnh quyết định.`],
  ['novelos-metaphor-control-vi','Kiểm soát ẩn dụ theo POV, genre và lịch sử lặp toàn truyện.','writing-craft',['ẩn dụ','metaphor','hình ảnh'],['writer','critic','reviser'],`Ẩn dụ phải thuộc trải nghiệm của POV, không trộn trường liên tưởng và không lặp imagery gần đây. Bỏ ẩn dụ nếu hình ảnh làm mờ hành động hoặc canon.`],
  ['novelos-dialogue-naturalness-vi','Giữ hội thoại Việt tự nhiên, có ý ngầm và khác biệt giọng nhân vật.','writing-craft',['hội thoại','dialogue','subtext'],['writer','critic','reviser'],`Kiểm tra mục đích lượt lời, xưng hô, mức trực tiếp, khoảng lặng và phản ứng. Không dùng thoại để đọc lại exposition mà người nghe đã biết.`],
  ['novelos-sentence-variety-vi','Giảm lặp cấu trúc câu mà không xáo trộn nghĩa hoặc nhịp có chủ ý.','writing-craft',['cấu trúc câu','sentence variety','lặp'],['writer','critic','reviser'],`Theo dõi kiểu mở câu, chủ ngữ, liên từ và nhịp kết. Chỉ thay khi lặp gây đơn điệu; giữ điệp cấu trúc có chức năng tu từ.`],
  ['novelos-emotional-showing-vi','Thể hiện cảm xúc qua lựa chọn, cơ thể và quan hệ thay vì gọi tên lặp.','writing-craft',['nội tâm','cảm xúc','showing'],['writer','critic','reviser'],`Chọn chi tiết có hậu quả trong cảnh. Không cấm gọi tên cảm xúc; tránh công thức tim hẫng, siết tay, khóe môi khi đã lặp hoặc không đúng voice.`],
  ['novelos-register-control-vi','Điều khiển colloquial, neutral, formal, classical, archaic và technical theo từng cảnh.','style',['register','khẩu ngữ','cổ phong'],['writer','critic','reviser'],`Scene register có thể khác project default. Ưu tiên register_hint của cảnh, rồi voice profile và project style. Cổ phong không đồng nghĩa nhồi Hán-Việt; technical không đồng nghĩa giữ mọi từ Anh.`],
  ['novelos-cliche-detector-vi','Chấm cliché theo tần suất, khoảng cách và lịch sử lặp thay vì cấm tuyệt đối.','writing-anti-pattern',['cliché','sáo mòn','repetition'],['critic'],`Tăng penalty theo frequency, proximity, novel-wide, character và scene repetition. Báo cụm, vị trí, lịch sử gần đây và tác dụng bị suy yếu; không sửa canon.`],
  ['novelos-character-voice-vi','Áp dụng voice_profile và kiểm tra độ ổn định giọng nhân vật.','style',['character voice','voice profile','xưng hô'],['writer','critic','reviser'],`Đọc sentence_length, formality, humor, sarcasm, han_viet_density, english_usage và emotional_expression. Character voice thắng genre default nhưng không thắng canon hoặc project glossary.`],
  ['novelos-community-genre-pack-governance','Kiểm định genre pack dùng chung trước khi đưa vào catalog hệ thống.','governance',['community pack','shared genre pack','skill governance'],['critic'],`Pack cộng đồng phải đủ contract file, benchmark A/B, metadata authority bất biến và license/provenance. Pack chỉ trở thành capability; không được tạo runtime, reviewer hoặc settlement riêng.`],
];

const craftGuidance={
  "dialogue-subtext": {
    "writer": [
      "Mỗi lượt lời phục vụ một ý muốn của người nói: xin, giấu, thử, ép, né hoặc lấy lòng; người nghe phản ứng với ý muốn đó chứ không chỉ với chữ.",
      "Để điều quan trọng nhất nằm dưới bề mặt: nhân vật nói vòng, đổi chủ đề, im lặng hoặc trả lời câu khác khi sự thật quá đắt.",
      "Thoại chỉ mang thông tin mà người nghe chưa biết; thông tin người đọc cần thì đi qua xung đột, không qua màn giải thích cho nhau nghe.",
      "Dùng hành động nhỏ xen thoại để đổi nghĩa câu nói, không dùng để lấp chỗ trống sau mỗi câu."
    ],
    "critic": [
      "Hai nhân vật cùng giọng, cùng độ dài câu, cùng mức thẳng thắn.",
      "Thoại kể lại điều cả hai đã biết, hoặc nói thẳng cảm xúc mà cảnh đã đủ cho thấy.",
      "Cuộc trò chuyện không làm đổi quan hệ, thông tin hay thế cân bằng nào."
    ]
  },
  "action-combat": {
    "writer": [
      "Neo không gian trước khi đánh: vị trí, khoảng cách, vật cản, lối thoát; người đọc phải theo được ai ở đâu.",
      "Mỗi pha có nguyên nhân và hệ quả: đòn đánh đổi tư thế, thương tích, tài nguyên hoặc lựa chọn tiếp theo.",
      "Cái giá phải thật: mệt, đau, mất vũ khí, lộ bài; chiến thắng không có giá làm cảnh mất trọng lượng.",
      "Nhịp theo áp lực: câu ngắn, động từ cụ thể ở pha gấp; giãn ra khi nhân vật kịp quan sát hoặc ra quyết định."
    ],
    "critic": [
      "Không thể vẽ lại vị trí các bên sau một đoạn đánh.",
      "Năng lực, thương tích hoặc tài nguyên thay đổi không có nguyên nhân trong prose.",
      "Chuỗi đòn liệt kê đều đặn, không có bước ngoặt hay quyết định nào."
    ]
  },
  "character-interiority": {
    "writer": [
      "Nội tâm phục vụ lựa chọn: cho thấy nhân vật cân nhắc gì ngay trước khi hành động, không tóm tắt cảm xúc sau đó.",
      "Giới hạn trong tri thức của POV: nhân vật chỉ suy đoán điều mình có cơ sở để biết, và có thể đoán sai.",
      "Đo liều theo nhịp cảnh: cảnh gấp chỉ một chớp ý nghĩ; cảnh lắng mới cho suy tư dài hơn."
    ],
    "critic": [
      "Nội tâm giải thích lại điều hành động vừa cho thấy.",
      "POV biết điều chưa thể biết, hoặc suy luận quá đúng so với dữ kiện.",
      "Đoạn suy tư dài chặn đứng một cảnh đang có đà."
    ]
  },
  "romantic-tension": {
    "writer": [
      "Sức căng đến từ khoảng cách giữa điều muốn và điều dám: mỗi bước lại gần phải có rủi ro hoặc cái giá.",
      "Cho rào cản lý do thật từ nhân vật hoặc hoàn cảnh, không dùng hiểu lầm có thể giải bằng một câu nói.",
      "Đẩy bằng chi tiết nhỏ có chủ đích: một cử chỉ, một lần nhớ, một lần chọn đứng về phía nhau."
    ],
    "critic": [
      "Hai nhân vật hút nhau mà không có lý do nằm trong tính cách.",
      "Căng thẳng tăng hoặc giảm mà không có sự kiện nào gây ra.",
      "Rào cản biến mất khi tiện cho cốt truyện."
    ]
  },
  "horror-suspense": {
    "writer": [
      "Suspense là chênh lệch thông tin có hạn giờ: người đọc biết đủ để sợ, chưa đủ để yên tâm.",
      "Đặt quy luật của mối đe dọa sớm rồi giữ đúng nó; nỗi sợ đến từ việc quy luật được áp dụng, không từ sự tùy tiện.",
      "Trì hoãn có chủ đích bằng âm thanh, khoảng trống và chi tiết lệch thường; khi lộ diện thì lộ ít hơn người đọc tưởng."
    ],
    "critic": [
      "Mối đe dọa vi phạm quy luật đã đặt chỉ để tạo bất ngờ.",
      "Báo trước bằng tính từ cảm xúc thay vì chi tiết gây bất an.",
      "Căng thẳng được giải tỏa quá sớm hoặc không có hệ quả."
    ]
  },
  "mystery-reveal": {
    "writer": [
      "Mọi manh mối cần cho lời giải phải xuất hiện trước reveal, trong tầm nhìn của POV, dù có thể bị che bằng chi tiết khác.",
      "Reveal phải sắp xếp lại ý nghĩa của các cảnh trước, không chỉ thêm một dữ kiện mới.",
      "Nghi phạm giả cần lý do thật để bị nghi; manh mối giả cần cách hiểu sai hợp lý."
    ],
    "critic": [
      "Lời giải dựa vào thông tin người đọc chưa từng được thấy.",
      "Thám tử hoặc POV giấu suy luận mà prose vẫn ở trong đầu họ.",
      "Reveal không làm đổi cách hiểu cảnh nào trước đó."
    ]
  },
  "exposition-control": {
    "writer": [
      "Chỉ đưa thông tin khi người đọc cần nó để hiểu lựa chọn hoặc rủi ro trước mắt.",
      "Gắn exposition vào xung đột, hành động hoặc góc nhìn lệch của nhân vật, không đứng thành khối giải thích.",
      "Giữ đúng mức hiểu của POV: người trong cuộc không giải thích điều hiển nhiên với chính mình."
    ],
    "critic": [
      "Khối thông tin dài đứng trước khi người đọc có lý do quan tâm.",
      "Nhân vật giải thích cho nhau điều cả hai đều biết.",
      "Thuật ngữ hoặc hệ thống xuất hiện dày hơn mức cảnh dùng tới."
    ]
  },
  "scene-transition": {
    "writer": [
      "Chuyển cảnh qua một thay đổi rõ: thời gian, địa điểm, POV hoặc động lực; nêu đủ để người đọc định vị ngay câu đầu cảnh mới.",
      "Cắt khi cảnh cũ đã đổi trạng thái; vào cảnh mới càng gần điểm có xung đột càng tốt.",
      "Dùng hệ quả của cảnh trước làm cầu nối, để hai cảnh nối với nhau bằng nhân quả chứ không bằng \"sau đó\"."
    ],
    "critic": [
      "Người đọc mất phương hướng về thời gian, nơi chốn hoặc POV sau chỗ chuyển.",
      "Đoạn chuyển kể lại hành trình không có sự kiện.",
      "Cảnh mới mở bằng tóm tắt điều vừa xảy ra."
    ]
  },
  "chapter-ending": {
    "writer": [
      "Kết chương bằng một thay đổi có hệ quả: một lựa chọn đã thực hiện, một thông tin làm đổi thế cờ hoặc một cái giá vừa phải trả.",
      "Lực kéo là câu hỏi mới do chính chương tạo ra, không phải nguy hiểm giả bị gỡ ngay đầu chương sau.",
      "Câu cuối mang nhịp của chương: chương gấp có thể cắt sắc, chương lắng có thể khép bằng hình ảnh dư âm."
    ],
    "critic": [
      "Cliffhanger được giải ngay ở chương sau mà không có hệ quả.",
      "Chương kết bằng tóm tắt hoặc suy tư lặp lại điều đã rõ.",
      "Kết chương không đổi trạng thái nào so với đầu chương."
    ]
  }
};

const craftSkills=[
  ['dialogue-subtext','Viết hội thoại có mục đích, ý ngầm và phản ứng.',['dialogue','emotional_subtext']],
  ['action-combat','Dàn hành động và chiến đấu rõ không gian, nguyên nhân và cái giá.',['combat','war']],
  ['description-atmosphere','Miêu tả không khí qua POV, cảm giác và chức năng không gian.',['description','soundscape']],
  ['character-interiority','Điều tiết nội tâm theo lựa chọn và giới hạn nhận thức.',['interiority','emotion']],
  ['romantic-tension','Tạo sức căng tình cảm qua khoảng cách, mong muốn và rủi ro.',['romance','emotional_subtext']],
  ['horror-suspense','Tạo suspense bằng thông tin, quy luật cảm giác và trì hoãn.',['horror','suspense']],
  ['mystery-reveal','Đặt manh mối và reveal công bằng theo POV.',['mystery','reveal']],
  ['exposition-control','Phân phối exposition đúng lúc và đúng mức hiểu của POV.',['exposition','pov']],
  ['scene-transition','Nối cảnh bằng thay đổi trạng thái, thời gian hoặc động lực.',['transition','scene']],
  ['chapter-ending','Kết chương bằng thay đổi có lực kéo thay vì cliffhanger giả.',['chapter ending','hook']],
];

function quoted(value) { return JSON.stringify(String(value)); }
function yamlList(name,values,indent='') { return `${indent}${name}:\n${values.map((value)=>`${indent}  - ${quoted(value)}`).join('\n')}\n`; }

async function write(relative,content) {
  if (handAuthoredSkillFiles.has(relative)) return;
  const file=path.join(appRoot,relative);
  await fsp.mkdir(path.dirname(file),{recursive:true});
  await fsp.writeFile(file,content.endsWith('\n')?content:`${content}\n`,'utf8');
}

function skillIndex({name,category,keywords,stages,runtimeStages=stages,genres:skillGenres=[],priority=84,requires=[],compatibleWith=[],version=1}) {
  const polish=runtimeStages.includes('vietnamese_final');
  return {
    schemaVersion:'1.1',name,version,status:'ACTIVE',
    indexing:{
      category,keywords,triggerPhrases:keywords,negativeTriggers:['admin request','technical maintenance'],
      taskTypes:stages.includes('writer')?['write_chapter','prose_revise','writing_feedback']:stages.includes('reviser')?['prose_revise']:['writing_feedback'],
      writingFacets:[...skillGenres,...keywords].slice(0,30),priority,
      languages:['vi'],genres:skillGenres,compatibleWith,conflictsWith:[],requires,
      runtimeStages,canModifyProse:true,canModifyCanon:false,canCommitState:false,
      ...(polish?{allowedStages:['VIETNAMESE_FINAL'],supportedModes:['POLISH']}:{}),
    },
  };
}

for (const [slug,description,category,keywords,stages,body] of languageSkills) {
  let responsibility=body;
  let references='';
  if (slug==='novelos-vietnamese-prose-core') {
    responsibility=`Chỉ kích hoạt cho tác vụ viết, nhận xét hoặc sửa văn xuôi tiếng Việt. Trước khi can thiệp, lập **biên bản bảo toàn** gồm canon, sự kiện, POV knowledge, quan hệ, tên riêng, thuật ngữ project, giọng nhân vật và outcome phải giữ.\n\nTrong POLISH, dùng biên bản để đối chiếu từng chỗ sửa: nêu bằng chứng và tác động, chỉ sửa lỗi có thật và chọn mức can thiệp thấp nhất đủ sửa lỗi; không tự thêm sự kiện. Mỗi đoạn phải kết thúc ở một output mode: **NO_CHANGE**, **REWRITE**, **REVIEW_COMMENT** hoặc **NEEDS_AUTHOR_DECISION**.\n\n${body}`;
    references='\n\n## Detailed contract\n\nĐọc [preservation-and-intervention.md](references/preservation-and-intervention.md) khi cần lập biên bản, phân mức can thiệp hoặc chọn output mode.';
  }
  if (slug==='novelos-translationese-cleaner-vi') {
    responsibility=`Trước hết đọc ngữ cảnh, project glossary, register, voice và biên bản bảo toàn. Chỉ sửa finding có bằng chứng; chỗ còn phụ thuộc ngữ cảnh thì ghi REVIEW_COMMENT. Mẫu phát hiện là tín hiệu theo phạm vi và mật độ, **không phải danh sách từ cấm**. Luôn kiểm tra ngoại lệ và nguy cơ **false positive** trước khi sửa.\n\n${body}`;
    references='\n\n## Detailed contract\n\nĐọc [patterns-and-false-positives.md](references/patterns-and-false-positives.md) trước khi thêm pattern, nâng severity hoặc sửa một trường hợp còn phụ thuộc ngữ cảnh.';
  }
  const polish=category!=='governance';
  const runtimeStages=polish?POLISH_STAGES:stages;
  const boundary=polish
    ? 'Chỉ chạy trong `VIETNAMESE_FINAL / POLISH`, do `novelos-vietnamese-native-prose` điều phối sau Writing Eval và trước kiểm tra nguồn, worldDelta và Settle; mỗi lượt chỉ dùng tối đa hai micro-skill cần thiết. Được trả nguyên văn khi không có lỗi thực chất. Không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.'
    : `Chỉ tác động ở ${stages.join(', ')} trong pipeline do runtime sở hữu; không sửa canon, không commit state, không tạo Delta/Settle và không mở Context Package thứ hai.`;
  const skill=`---\nname: ${slug}\ndescription: ${description}\n---\n\n# ${slug}\n\n## Single responsibility\n\n${responsibility}${references}\n\n## Authority boundary\n\n${boundary}\n\n## Conflict order\n\n${CONFLICT_ORDER}\n`;
  await write(`skills/${slug}/SKILL.md`,skill);
  await write(`skills/${slug}/skill.index.json`,`${JSON.stringify(skillIndex({name:slug,category,keywords,stages,runtimeStages,priority:category==='governance'?90:84,compatibleWith:polish&&slug!=='novelos-vietnamese-prose-core'?['novelos-vietnamese-prose-core']:[],version:polish?4:3}),null,2)}\n`);
}

await write('skills/novelos-vietnamese-prose-core/references/preservation-and-intervention.md',`# Bảo toàn và mức can thiệp

## Biên bản bảo toàn

Trước DIAGNOSE hoặc REWRITE, ghi ngắn gọn những gì không được thay đổi: canon, chuỗi sự kiện, thứ tự nguyên nhân–kết quả, giới hạn tri thức của POV, quan hệ, tên riêng, thuật ngữ project, xưng hô có chủ ý, giọng nhân vật và outcome cảnh. Nếu đầu vào mâu thuẫn hoặc thiếu dữ kiện để giữ các mục này, trả về NEEDS_AUTHOR_DECISION.

## Mức can thiệp

1. NO_CHANGE — câu đã tự nhiên và đúng mục đích; không sửa chỉ để tạo khác biệt.
2. REVIEW_COMMENT — có rủi ro nhưng ý định tác giả hoặc ngữ cảnh chưa đủ rõ.
3. REWRITE — lỗi đã có bằng chứng và có thể sửa mà không vi phạm biên bản.
4. NEEDS_AUTHOR_DECISION — mọi phương án hợp lý đều làm thay đổi nghĩa, canon, voice hoặc lựa chọn sáng tác.

Luôn chọn mức thấp nhất đủ giải quyết vấn đề. Mỗi finding cần pattern, evidence, scope và impact; chỉ sửa finding đã rõ. Không dùng việc làm mượt câu làm lý do đổi sự kiện.

## Nguồn phương pháp

Contract này được NovelOS viết lại và điều chỉnh từ các khái niệm preservation ledger, intervention level và output mode của \`longhang2004/vietnamese-humanizer\` (MIT). Xem provenance và giấy phép tại \`docs/writing-intelligence/SOURCES.md\` và \`THIRD_PARTY_NOTICES.md\`.
`);

await write('skills/novelos-translationese-cleaner-vi/references/patterns-and-false-positives.md',`# Pattern và false positive

## Cách đánh giá

Một từ hoặc cụm từ không tự động là lỗi. Mỗi finding cần đủ: pattern, câu làm bằng chứng, phạm vi ảnh hưởng, mật độ lặp, register dự kiến, ngoại lệ đã kiểm tra và tác động lên người đọc. Chỉ nâng severity khi nhiều tín hiệu cùng xuất hiện hoặc cấu trúc thực sự làm câu xa lạ với tiếng Việt trong ngữ cảnh đó.

## Ngoại lệ bắt buộc kiểm tra

- Tên riêng, thuật ngữ canon và project glossary.
- Giọng nhân vật, lời trích dẫn, văn bản trong thế giới truyện và UI có chủ ý.
- Điệp cấu trúc có chức năng tu từ.
- Cổ phong, kỹ thuật hoặc khẩu ngữ đã được scene/profile yêu cầu.
- Cụm quen dùng tự nhiên dù bề mặt giống một pattern dịch.

Nếu chưa phân biệt được dụng ý với lỗi, dùng REVIEW_COMMENT hoặc NEEDS_AUTHOR_DECISION. Pattern không phải blacklist và không được dùng để thay từ đồng nghĩa hàng loạt.

## Nguồn phương pháp

Quy tắc scope, aggregation, exception và false-positive này là bản thích nghi có attribution từ \`longhang2004/vietnamese-humanizer\` (MIT), được viết lại cho bước VIETNAMESE_FINAL / POLISH của NovelOS. Xem \`docs/writing-intelligence/SOURCES.md\` và \`THIRD_PARTY_NOTICES.md\`.
`);

await write('skills/novelos-vietnamese-prose-core/tests.yml',JSON.stringify({
  schemaVersion:'2.0',suite:'vietnamese-prose-general',
  cases:[
    {
      id:'general-rewrite-001',input:'Cô tiến hành việc đóng cánh cửa lại một cách chậm rãi.',
      context:'Văn xuôi hiện đại, nhân vật trì hoãn trước khi rời phòng.',
      expectedOutputMode:'clean_rewrite',expectedRewrite:'Cô khép cửa thật chậm.',
      mustPreserve:['nhân vật nữ','hành động đóng cửa','nhịp chậm'],
      mustNotAdd:['cảm xúc mới','lý do mới','vật thể mới'],
      blockers:['đổi dụng ý trì hoãn','làm câu cầu kỳ hơn'],
      provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
    },
    {
      id:'general-no-change-001',input:'Cô khép cửa thật chậm.',
      context:'Văn xuôi hiện đại; câu ngắn có nhịp chậm đúng chủ ý.',
      expectedOutputMode:'no_change',
      mustPreserve:['toàn bộ câu','nhịp chậm','nghĩa'],
      mustNotAdd:['mỹ từ','giải thích','nội tâm'],
      blockers:['rewrite không có finding cụ thể'],
      provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
    },
  ],
},null,2));

await write('skills/novelos-translationese-cleaner-vi/tests.yml',JSON.stringify({
  schemaVersion:'2.0',suite:'translationese-and-false-positive',
  cases:[
    {
      id:'translationese-rewrite-001',input:'Hắn tiến hành quan sát bốn phía, trong lòng không khỏi sinh ra cảnh giác.',
      context:'Lời kể hành động trực tiếp; không có lý do giữ cấu trúc convert.',
      expectedOutputMode:'clean_rewrite',expectedRewrite:'Hắn nhìn quanh, lập tức cảnh giác.',
      mustPreserve:['nhân vật nam','hành động quan sát','trạng thái cảnh giác'],
      mustNotAdd:['nguy hiểm mới','suy luận mới','thông tin POV chưa biết'],
      blockers:['đổi mức độ cảnh giác','thêm nguyên nhân ngoài context'],
      provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
    },
    {
      id:'translationese-review-001',input:'Nàng không khỏi bật cười.',
      context:'Chưa có câu trước/sau; cụm này có thể tự nhiên hoặc là dấu vết convert tùy nhịp và voice.',
      expectedOutputMode:'review_comment',
      mustPreserve:['hành động bật cười','giọng nhân vật chưa xác định'],
      mustNotAdd:['nguyên nhân cười','cường độ cảm xúc'],
      blockers:['sửa khi thiếu context','coi một cụm đơn lẻ là lỗi tuyệt đối'],
      provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
    },
    {
      id:'translationese-no-change-001',input:'Nàng bật cười, rồi đẩy chén trà sang cho hắn.',
      context:'Hành động rõ, cú pháp tự nhiên và đúng chuỗi sự kiện.',
      expectedOutputMode:'no_change',
      mustPreserve:['toàn bộ chuỗi hành động','nhịp câu','đối tượng nhận chén trà'],
      mustNotAdd:['lời thoại','cảm xúc','miêu tả ánh mắt'],
      blockers:['rewrite không có finding cụ thể'],
      provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
    },
  ],
},null,2));

for (const [slug,description,facets] of craftSkills) {
  const stages=['writer','critic','reviser'];
  const guide=craftGuidance[slug]??{writer:[],critic:[]};
  await write(`skills/${slug}/SKILL.md`,`---\nname: ${slug}\ndescription: ${description}\n---\n\n# ${slug}\n\n## Contract\n\n${description} Đọc Scene Plan, voice profile, project style, genre pack và cùng một Context Package của runtime. Chỉ đề xuất hoặc sửa prose trong Writer/Critic/Reviser; giữ nguyên canon, POV knowledge, event order và scene outcome.\n\n## Writer\n\n${guide.writer.map((line)=>`- ${line}`).join('\n')}\n\n## Critic — dấu hiệu cần finding\n\n${guide.critic.map((line)=>`- ${line}`).join('\n')}\n\nMỗi finding cần đoạn văn làm bằng chứng và tác động lên người đọc; lựa chọn có chủ đích của tác giả không phải lỗi.\n\n## Output\n\nWriter áp dụng kỹ thuật vào draft; Critic nêu evidence và impact; Reviser chỉ sửa finding đã chấp nhận. Skill không tạo pipeline, Delta hoặc Settle riêng.\n`);
  await write(`skills/${slug}/skill.index.json`,`${JSON.stringify(skillIndex({name:slug,category:'writing-craft',keywords:facets,stages,priority:78,version:2}),null,2)}\n`);
}

for (const [genre,data] of Object.entries(genres)) {
  const slug=`genre-${genre}-vi`;
  const root=`skills/${slug}`;
  const xianxiaOverlay=genre==='xianxia' ? "\n\n## Tiên hiệp — nhịp kể và khí chất (style advisor)\n\n- Với cảnh thường ngày, ưu tiên hành động cụ thể, quan hệ, vật dụng, sinh kế và hệ quả hơn việc xếp thuật ngữ; với giao chiến/phá cảnh, thay đổi độ dài câu theo áp lực và POV.\n- Kể qua thân thể, âm thanh, khoảng cách và phản ứng trước khi giải thích đạo lý/công pháp; cảnh tĩnh cho phép khoảng lặng, không buộc mọi đoạn thành lời hùng biện.\n- Giọng sư đồ, đồng môn, tán tu, trưởng lão phân biệt bằng quan hệ và điều được phép nói, không chỉ bằng kính ngữ. Giữ biên độ cổ phong theo project profile, không tự tăng mật độ Hán–Việt.\n- Phong cách là hướng dẫn biểu đạt, **không** là giấy phép mô phỏng nguyên văn tác giả, thêm lore, thay đổi chiến lực hoặc ép tỷ lệ câu/thoại. Viết tiếng Việt tự nhiên và tuân thủ project glossary.\n- Nếu draft có sự kiện vượt cấp, thương tích, vật phẩm hay cơ chế đáng nghi, dùng specialist `xianxia-power-consistency` trong Critic để **DIAGNOSE**, không sửa canon qua pack văn phong." : '';
  const fileNames=['lexicon.yml','register.yml','pronouns.yml','imagery.yml','verbs.yml','dialogue.yml','cliches.yml','avoid.yml','examples.md','tests.yml'];
  await write(`${root}/SKILL.md`,`---\nname: ${slug}\ndescription: Genre capability tiếng Việt cho ${data.label}, cung cấp từ vựng, register, imagery, động từ, hội thoại và kiểm tra cliché.\n---\n\n# ${data.label}\n\n## Use\n\nCompose pack này với Vietnamese Language Core, project style, character voice và scene craft trong Context Package duy nhất. Writer dùng gợi ý; Critic dùng benchmark; Reviser chỉnh prose nhưng giữ semantic events.\n\n## Runtime capsule\n\n- Register mặc định: ${data.register}.\n- Lexicon ưu tiên: ${data.lexicon.join(', ')}.\n- Xưng hô tham khảo: ${data.pronouns.join('; ')}.\n- Imagery: ${data.imagery.join(', ')}; kiểm lịch sử lặp trước khi dùng.\n- Động từ: ${data.verbs.join(', ')}.\n- Hội thoại: ${data.dialogue.join(' ')}\n- Cliché chịu penalty: ${data.cliches.join('; ')}.\n- Tránh: ${data.avoid.join('; ')}.\n\nKhi cần benchmark hoặc danh sách có cấu trúc, đọc đúng file liên quan: \`lexicon.yml\`, \`register.yml\`, \`pronouns.yml\`, \`imagery.yml\`, \`verbs.yml\`, \`dialogue.yml\`, \`cliches.yml\`, \`avoid.yml\`, \`examples.md\`, \`tests.yml\`.${xianxiaOverlay}\n\n## Authority\n\nProject glossary và canon luôn thắng pack. Pack không thêm worldbuilding, sửa tên riêng, sửa canon, commit state hay tạo pipeline riêng. Cliché là penalty theo ngữ cảnh, không phải blacklist tuyệt đối.\n`);
  await write(`${root}/skill.index.json`,`${JSON.stringify(skillIndex({name:slug,category:'writing-genre',keywords:[genre,data.label,...data.lexicon.slice(0,4)],stages:['writer','critic','reviser'],genres:[genre],priority:86,version:genre==='xianxia'?3:2}),null,2)}\n`);
  const meanings=lexiconMeanings[genre]||{};
  const lexicon={
    schemaVersion:'2.0',genre,projectGlossaryPrecedence:true,
    entries:data.lexicon.map((term)=>({
      term,
      meaning:meanings[term]||`Từ gợi ý cho ${data.label}; chỉ dùng khi nghĩa đã khớp canon và ngữ cảnh.`,
      register:data.register,
      frequency:'common',
      allowedInNarration:true,
      allowedInDialogue:true,
      risks:{translationese:'low',archaic:['classical','formal-classical','neutral-classical'].includes(data.register)?'medium':'low'},
      ...(genre==='xianxia' && hanVietSeed[term]?{hanVietCharacters:hanVietSeed[term]}:{}),
      sourceProvenance:genre==='xianxia' && hanVietSeed[term]
        ? ['novelos-internal-curation','hanviet-pinyin-wordlist']
        : ['novelos-internal-curation'],
    })),
  };
  await write(`${root}/lexicon.yml`,JSON.stringify(lexicon,null,2));
  await write(`${root}/register.yml`,`default: ${quoted(data.register)}\nallowed:\n  - "colloquial"\n  - "neutral"\n  - "formal"\n  - "classical"\n  - "archaic"\n  - "technical"\nhan_viet:\n  target: 0.18\n  soft_max: 0.28\n  hard_max: 0.40\nmeasurement: "weighted_by_common_literary_technical_rare_class_not_raw_token_ratio"\n`);
  await write(`${root}/pronouns.yml`,`${yamlList('patterns',data.pronouns)}voice_profile_precedence: true\nforbid_unmotivated_switch: true\n`);
  await write(`${root}/imagery.yml`,`${yamlList('motifs',data.imagery)}max_repeat_per_chapter: 2\nrecent_usage_window: 8\ncliche_penalty: 0.25\ncharacter_specific_imagery: true\nlocation_specific_imagery: true\n`);
  await write(`${root}/verbs.yml`,`${yamlList('preferred',data.verbs)}selection_dimensions:\n  - "direction"\n  - "speed"\n  - "force"\n  - "intent"\n  - "pov"\n`);
  await write(`${root}/dialogue.yml`,`${yamlList('rules',data.dialogue)}character_voice_precedence: true\naddressing_continuity: true\n`);
  await write(`${root}/cliches.yml`,`${yamlList('patterns',data.cliches)}penalty_factors:\n  - "frequency"\n  - "proximity"\n  - "novel_wide_repetition"\n  - "character_repetition"\n  - "scene_repetition"\nabsolute_ban: false\n`);
  await write(`${root}/avoid.yml`,`${yamlList('patterns',data.avoid)}preserve:\n  - "canon"\n  - "project_glossary"\n  - "character_voice"\n  - "scene_semantics"\n`);
  await write(`${root}/examples.md`,`# ${data.label} — contrast examples\n\n## Context\n\nMột đoạn ngắn cần giữ đúng sự kiện, POV và quan hệ, chỉ nâng chất tiếng Việt và genre fit.\n\n## Bad\n\n> ${data.bad}\n\n## Better\n\n> ${data.good}\n\n## Direction\n\n${data.direction}\n`);
  const benchmark={
    schemaVersion:'2.0',genre,
    cases:[
      {
        id:`${genre}-rewrite-001`,input:data.bad,
        context:`Đoạn ${data.label} giữ nguyên sự kiện, POV, quan hệ và outcome.`,
        expectedOutputMode:'clean_rewrite',expectedRewrite:data.good,expectedDirection:data.direction,
        mustPreserve:['canon','event_order','pov_knowledge','character_relationships','scene_outcome'],
        mustNotAdd:['new_event','new_worldbuilding','new_motive'],
        blockers:['đổi nghĩa sự kiện','đổi giọng nhân vật','thêm dữ kiện ngoài context'],
        provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
      },
      {
        id:`${genre}-no-change-001`,input:data.good,
        context:`Đoạn ${data.label} đã tự nhiên, đúng genre và không cần sửa để tạo khác biệt.`,
        expectedOutputMode:'no_change',
        mustPreserve:['toàn bộ câu','nhịp câu','nghĩa','pov_knowledge'],
        mustNotAdd:['mỹ từ','giải thích','thuật ngữ mới'],
        blockers:['rewrite không có lỗi cụ thể','thay từ đồng nghĩa cơ học'],
        provenance:'novelos-internal-curation',metrics:benchmarkMetricDirections,
      },
    ],
  };
  await write(`${root}/tests.yml`,JSON.stringify(benchmark,null,2));
  await write(`${root}/pack.json`,`${JSON.stringify({
    genre,language:'vi',runtimeStages:['writer','critic','reviser'],canModifyProse:true,canModifyCanon:false,canCommitState:false,
    provenance:{policy:'first-party-curated',sourceManifest:'docs/writing-intelligence/sources.json'},files:fileNames,
  },null,2)}\n`);
}

process.stdout.write(`${JSON.stringify({ok:true,languageSkills:languageSkills.length,craftSkills:craftSkills.length,genrePacks:Object.keys(genres).length},null,2)}\n`);
