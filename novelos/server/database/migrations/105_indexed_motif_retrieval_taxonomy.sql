-- Keep motif taxonomy classification centered on the resource's primary meaning.
-- Explicit taxonomy remains authoritative. Motif descriptions may contain example
-- applications and must not pull the whole resource into an incidental branch.

create or replace function public.story_resource_taxonomy_leaf(
  p_table text,
  p_payload jsonb
) returns text
language plpgsql
immutable
as $$
declare
  v_text text := lower(coalesce(p_payload::text, ''));
  v_primary_text text := lower(concat_ws(
    ' ',
    coalesce(p_payload->>'name', ''),
    coalesce(p_payload->>'summary', ''),
    coalesce(p_payload->>'category', ''),
    coalesce(p_payload->'tags', '[]'::jsonb)::text,
    coalesce(p_payload->'applicable_contexts', '[]'::jsonb)::text
  ));
  v_current text := coalesce(p_payload->>'taxonomy_key', '');
  v_kind text := upper(coalesce(p_payload->>'resource_kind', ''));
  v_category text := lower(coalesce(p_payload->>'category', 'general'));
begin
  if v_current <> '' and v_current not in (
    'skill.general', 'idea.general', 'motif.general', 'style.general',
    'scene.description.general', 'style.profile'
  ) then
    return v_current;
  end if;

  if p_table = 'story_styles' and v_kind = 'SCENE_DESCRIPTION' then
    if v_text ~ '(đánh nhau|chiến đấu|combat|fight|battle)' then
      if v_text ~ '(đấu tay đôi|đơn đấu|duel|one-on-one)' then
        if v_text ~ '(kiếm|sword|kiếm pháp)' then
          if v_text ~ '(cận chiến|close quarters|melee)' then
            return 'scene.combat.duel.sword.close-quarters';
          end if;
          return 'scene.combat.duel.sword';
        end if;
        return 'scene.combat.duel';
      end if;
      if v_text ~ '(phục kích|ambush)' then return 'scene.combat.ambush'; end if;
      return 'scene.combat.general';
    end if;
    if v_text ~ '(giao dịch|transaction|deal|trade)' then
      if v_text ~ '(mặc cả|trả giá|bargain|haggl)' then
        return 'scene.interaction.transaction.bargain';
      end if;
      if v_text ~ '(đấu giá|auction)' then
        return 'scene.interaction.transaction.auction';
      end if;
      return 'scene.interaction.transaction.general';
    end if;
    if v_text ~ '(tông môn|tông phái|sect|school)' then
      if v_text ~ '(cảnh đẹp|toàn cảnh|vista|panorama|scenic|phong cảnh)' then
        if v_text ~ '(núi|sơn môn|mountain|peak)' then
          return 'scene.setting.sect.vista.mountain';
        end if;
        return 'scene.setting.sect.vista.general';
      end if;
      return 'scene.setting.sect.general';
    end if;
    if v_text ~ '(chợ|phường thị|market|bazaar)' then
      return 'scene.setting.market.general';
    end if;
    if v_text ~ '(đối thoại|dialogue|conversation)' then
      return 'scene.interaction.dialogue.general';
    end if;
    if v_text ~ '(xã giao|social interaction|banquet|yến tiệc|tiệc)' then
      return 'scene.interaction.social.general';
    end if;
    if v_text ~ '(cảm xúc|emotional|emotion)' then
      return 'scene.expression.emotion.general';
    end if;
    if v_text ~ '(tâm lý|psychological|nội tâm|internal conflict)' then
      return 'scene.expression.psychological.general';
    end if;
    if v_text ~ '(luyện đan|alchemy|pill refining)' then
      return 'scene.craft.alchemy.general';
    end if;
    if v_text ~ '(luyện khí|forging|artifact crafting|rèn)' then
      return 'scene.craft.forging.general';
    end if;
    if v_text ~ '(trận pháp|formation|array)' then
      return 'scene.craft.formation.general';
    end if;
    return 'scene.description.general';
  end if;

  if p_table = 'story_styles' then
    return 'style.profile';
  end if;

  if p_table = 'story_motifs' then
    -- Category is curated source metadata, so it is stronger than incidental
    -- example keywords in description_md.
    if v_category = 'faction' then
      if v_primary_text ~ '(cộng đồng nhỏ|small communit|bộ lạc|tribe|nhóm săn|hunting group|phá chuẩn mực|chuẩn mực|norm enforcement|social sanction|hắt hủi|ostraci|bất chia|cô lập|reputation|uy tín)' then
        return 'motif.faction.community';
      end if;
      if v_primary_text ~ '(sect|tông môn|tông phái)' then
        return 'motif.faction.sect';
      end if;
      return 'motif.faction.general';
    end if;
    if v_category = 'war' then return 'motif.war.general'; end if;
    if v_category = 'secret_realm' then return 'motif.secret-realm.general'; end if;
    if v_category = 'market' then return 'motif.market.general'; end if;
    if v_category = 'craft' then
      if v_primary_text ~ '(alchemy|luyện đan)' then return 'motif.craft.alchemy'; end if;
      if v_primary_text ~ '(forging|luyện khí|rèn)' then return 'motif.craft.forging'; end if;
      if v_primary_text ~ '(formation|array|trận pháp)' then return 'motif.craft.formation'; end if;
      return 'motif.craft.general';
    end if;

    if v_primary_text ~ '(combat|fight|battle|chiến đấu|đánh nhau)' then
      if v_primary_text ~ '(duel|đơn đấu|đấu tay đôi)' then return 'motif.combat.duel'; end if;
      if v_primary_text ~ '(ambush|phục kích)' then return 'motif.combat.ambush'; end if;
      return 'motif.combat.general';
    end if;
    if v_primary_text ~ '(transaction|trade|giao dịch)' then
      if v_primary_text ~ '(bargain|mặc cả|trả giá)' then return 'motif.transaction.bargain'; end if;
      if v_primary_text ~ '(auction|đấu giá)' then return 'motif.transaction.auction'; end if;
      return 'motif.transaction.general';
    end if;
    if v_primary_text ~ '(market|chợ|phường thị|thị trường)' then return 'motif.market.general'; end if;
    if v_primary_text ~ '(cộng đồng nhỏ|small communit|bộ lạc|tribe|chuẩn mực|norm enforcement|hắt hủi|ostraci|cô lập)' then
      return 'motif.faction.community';
    end if;
    if v_primary_text ~ '(sect|tông môn|tông phái)' then return 'motif.faction.sect'; end if;
    if v_primary_text ~ '(war|chiến tranh|đại chiến|siege|thủ thành)' then return 'motif.war.general'; end if;
    if v_primary_text ~ '(secret realm|bí cảnh)' then return 'motif.secret-realm.general'; end if;
    if v_primary_text ~ '(pursuit|truy đuổi)' then return 'motif.pursuit.general'; end if;
    if v_primary_text ~ '(alchemy|luyện đan)' then return 'motif.craft.alchemy'; end if;
    if v_primary_text ~ '(forging|luyện khí|rèn)' then return 'motif.craft.forging'; end if;
    if v_primary_text ~ '(formation|array|trận pháp)' then return 'motif.craft.formation'; end if;
    if v_primary_text ~ '(crafting|chế tác|chế tạo|thủ công)' then return 'motif.craft.general'; end if;
    return 'motif.' || regexp_replace(v_category, '[^a-z0-9]+', '.', 'g');
  end if;

  if p_table = 'story_ideas' then
    if v_text ~ '(scene|cảnh)' then return 'idea.scene.general'; end if;
    if v_text ~ '(world|worldbuilding|thế giới)' then return 'idea.world.general'; end if;
    if v_text ~ '(motif|pattern|foreshadow|payoff|mystery)' then return 'idea.pattern.general'; end if;
    return 'idea.general';
  end if;

  if p_table = 'story_skills' then
    return 'skill.' || regexp_replace(v_category, '[^a-z0-9]+', '.', 'g');
  end if;

  return coalesce(nullif(v_current, ''), 'reference.general');
end;
$$;

create or replace function public.story_resource_taxonomy_facets(
  p_taxonomy_key text,
  p_payload jsonb
) returns text[]
language sql
immutable
as $$
  select array(
    select distinct value
    from unnest(array_cat(
      case
        when jsonb_typeof(p_payload->'facet_keys') = 'array' then
          array(select jsonb_array_elements_text(p_payload->'facet_keys'))
        else '{}'::text[]
      end,
      array_remove(array[
        case when p_taxonomy_key like 'scene.combat%' then 'scene:combat' end,
        case when p_taxonomy_key like '%.duel%' then 'scale:duel' end,
        case when p_taxonomy_key like '%.sword%' then 'weapon:sword' end,
        case when p_taxonomy_key like '%.transaction%' then 'interaction:transaction' end,
        case when p_taxonomy_key like '%.bargain%' then 'interaction:bargain' end,
        case when p_taxonomy_key like '%.auction%' then 'interaction:auction' end,
        case when p_taxonomy_key like '%.sect%' then 'setting:sect' end,
        case when p_taxonomy_key like '%.vista%' then 'description:vista' end,
        case when p_taxonomy_key like '%.market%' then 'setting:market' end,
        case when p_taxonomy_key like '%.dialogue%' then 'interaction:dialogue' end,
        case when p_taxonomy_key like '%.social%' then 'interaction:social' end,
        case when p_taxonomy_key like '%.alchemy%' then 'craft:alchemy' end,
        case when p_taxonomy_key like '%.forging%' then 'craft:forging' end,
        case when p_taxonomy_key like '%.formation%' then 'craft:formation' end,
        case when p_taxonomy_key like 'motif.faction.community%' then 'faction:community' end,
        case when p_taxonomy_key like 'motif.faction.community%' then 'governance:informal' end,
        case when p_taxonomy_key like 'motif.war%' then 'conflict:war' end,
        case when p_taxonomy_key like 'motif.secret-realm%' then 'setting:secret-realm' end,
        case when p_taxonomy_key in ('motif.craft', 'motif.craft.general') then 'craft:general' end
      ], null)
    )) value
    where value is not null and value <> ''
  );
$$;

-- Migration-time regression guards: examples in description_md may mention a sect,
-- but the primary community meaning must win. Explicit source taxonomy always wins.
do $$
declare
  v_leaf text;
begin
  v_leaf := public.story_resource_taxonomy_leaf(
    'story_motifs',
    jsonb_build_object(
      'taxonomy_key', 'motif.general',
      'name', 'Bộ quy tắc ứng xử để cộng đồng nhỏ tồn tại',
      'summary', 'Cộng đồng nhỏ xử lý người ích kỷ phá chuẩn mực bằng chế tài xã hội.',
      'category', 'FACTION',
      'tags', jsonb_build_array('cộng đồng nhỏ', 'chuẩn mực', 'uy tín'),
      'applicable_contexts', jsonb_build_array('nhóm sống dựa vào nhau'),
      'description_md', 'Dùng cho làng, đoàn thám hiểm và ví dụ tiểu tông môn.'
    )
  );
  if v_leaf <> 'motif.faction.community' then
    raise exception 'MOTIF_COMMUNITY_TAXONOMY_REGRESSION: %', v_leaf;
  end if;

  v_leaf := public.story_resource_taxonomy_leaf(
    'story_motifs',
    jsonb_build_object(
      'taxonomy_key', 'motif.explicit.custom',
      'name', 'Community example',
      'summary', 'Primary summary',
      'category', 'FACTION',
      'description_md', 'Example mentions tông môn.'
    )
  );
  if v_leaf <> 'motif.explicit.custom' then
    raise exception 'MOTIF_EXPLICIT_TAXONOMY_REGRESSION: %', v_leaf;
  end if;
end;
$$;
