# Writing Intelligence Facets

## Mục đích

Facets giúp Story Runtime retrieve đúng craft theo **loại cảnh**, không phải tag canon và không phải quota nội dung.

## Core facets

- `sect_scenery`: tiên môn, nội môn, lầu các, sinh hoạt thiết chế tu hành.
- `immortal_mountain`: tiên sơn, chủ phong, tuyết vực, linh sơn.
- `celestial_scale`: biển mây, thiên cung, cự vật, thiên ngoại dị tượng.
- `combat`: đơn đấu, đấu pháp, binh khí, yêu ma.
- `war`: đại quân, chiến trận, phòng tuyến, chiến trường.
- `formation`: trận kỳ, mắt trận, trận văn, cấm chế.
- `breakthrough`: phá cảnh, thiên kiếp, pháp tướng, dị tượng.
- `illusion`: huyễn thuật và hiện thực bị bóp méo.
- `aerial_combat`: chiến đấu ba chiều trên không.
- `arena_duel`: lôi đài, tỷ thí có biên giới, khán giả và áp lực danh dự.
- `soft_weapon`: roi, xích, nhuyễn binh nhiều đốt; quỹ đạo và truyền lực.
- `mass_battle`: quần chiến đông người; cụm giao chiến + state chiến trường.
- `immortal_demon_war`: chiến tranh tu hành quy mô lớn; quân trận, cường giả và dị vật cùng tác động.
- `layered_battlefield`: mặt đất–tầng thấp–không trung có nhân quả xuyên tầng.
- `siege_battle`: công–thủ phòng tuyến, điểm vỡ, cửa rút, tài sản phòng thủ.
- `battlefield_artifact`: pháp khí chiến trường/công thành có kíp vận hành, cost và hành lang sử dụng.
- `spell_barrage`: projectile tầm xa có đường đi, thời gian tới đích và counterplay.
- `soundscape`: âm thanh môi trường, chuyển động, va chạm và con người.
- `spatial_gate`: giới môn, khe giới, cổng không gian và world boundary.
- `high_tier_duel`: giao thủ tầng cao nhưng vẫn phải giữ map/cost/counterplay.
- `sword_dance`: kỹ pháp thiên về nhịp, quỹ đạo và grace.
- `dharma_form`: pháp tướng/đạo ảnh/cự hình.
- `transformation`: biến hình, hợp thể, composite body.
- `colossal_entity`: cự vật làm đổi địa hình/quyền sử dụng không gian.
- `dragon_magic`: long hình/long pháp có logic vận động riêng.
- `lightning_sword`: lôi kiếm/thiên lôi cần charge, path, contact, aftermath.
- `character_presence`: ngoại hình, khí chất, silhouette và hành vi neo nhân vật.
- `emotional_subtext`: tình cảm nằm dưới câu thoại/hành động.

## Rule

Facet chỉ giúp chọn reference. Sau retrieval vẫn phải tuân project canon/access/capability.

Nếu một project có craft đặc thù, project có thể thêm facet/local example; không copy global craft về project chỉ để thêm sample.
