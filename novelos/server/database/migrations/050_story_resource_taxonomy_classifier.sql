-- Keep legacy sync/import paths scalable by deriving fine taxonomy leaves when
-- a source has not supplied an explicit taxonomy yet. Explicit non-default keys win.

create or replace function public.story_resource_taxonomy_leaf(
  p_table text,
  p_payload jsonb
) returns text
language plpgsql
immutable
as $$
declare
  v_text text := lower(coalesce(p_payload::text, ''));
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
    if v_text ~ '(combat|fight|battle|chiến đấu|đánh nhau)' then
      if v_text ~ '(duel|đơn đấu|đấu tay đôi)' then return 'motif.combat.duel'; end if;
      if v_text ~ '(ambush|phục kích)' then return 'motif.combat.ambush'; end if;
      return 'motif.combat.general';
    end if;
    if v_text ~ '(transaction|trade|giao dịch)' then
      if v_text ~ '(bargain|mặc cả|trả giá)' then return 'motif.transaction.bargain'; end if;
      if v_text ~ '(auction|đấu giá)' then return 'motif.transaction.auction'; end if;
      return 'motif.transaction.general';
    end if;
    if v_text ~ '(market|chợ|phường thị)' then return 'motif.market.general'; end if;
    if v_text ~ '(sect|tông môn|tông phái)' then return 'motif.faction.sect'; end if;
    if v_text ~ '(pursuit|truy đuổi)' then return 'motif.pursuit.general'; end if;
    if v_text ~ '(alchemy|luyện đan)' then return 'motif.craft.alchemy'; end if;
    if v_text ~ '(forging|luyện khí|rèn)' then return 'motif.craft.forging'; end if;
    if v_text ~ '(formation|array|trận pháp)' then return 'motif.craft.formation'; end if;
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
        case when p_taxonomy_key like '%.formation%' then 'craft:formation' end
      ], null)
    )) value
    where value is not null and value <> ''
  );
$$;

create or replace function public.classify_story_resource_taxonomy()
returns trigger
language plpgsql
as $$
declare
  v_payload jsonb := to_jsonb(new);
  v_leaf text;
  v_terms text[];
begin
  v_leaf := public.story_resource_taxonomy_leaf(tg_table_name, v_payload);
  new.taxonomy_key := v_leaf;
  new.taxonomy_ancestors := public.story_taxonomy_ancestors(v_leaf);
  v_terms := array(
    select distinct lower(value)
    from unnest(array_cat(
      coalesce(new.index_terms, '{}'::text[]),
      array_cat(
        coalesce(new.taxonomy_ancestors, '{}'::text[]),
        case
          when jsonb_typeof(v_payload->'tags') = 'array' then
            array(select jsonb_array_elements_text(v_payload->'tags'))
          else '{}'::text[]
        end
      )
    )) value
    where value is not null and value <> ''
  );
  new.index_terms := v_terms;
  new.facet_keys := public.story_resource_taxonomy_facets(v_leaf, v_payload);
  return new;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array array['story_skills', 'story_ideas', 'story_motifs', 'story_styles']
  loop
    execute format('drop trigger if exists classify_%I_taxonomy on public.%I', v_table, v_table);
    execute format(
      'create trigger classify_%I_taxonomy before insert or update on public.%I for each row execute function public.classify_story_resource_taxonomy()',
      v_table, v_table
    );
  end loop;
end;
$$;

-- Re-run classification for existing rows so old coarse records become searchable
-- through the new tree immediately after migration.
update public.story_skills set taxonomy_key = taxonomy_key;
update public.story_ideas set taxonomy_key = taxonomy_key;
update public.story_motifs set taxonomy_key = taxonomy_key;
update public.story_styles set taxonomy_key = taxonomy_key;
