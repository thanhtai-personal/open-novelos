-- A copyedit changes prose only, never node identity, hierarchy, order,
-- canon/character references, approval status, or chapter numbering.
create or replace function public.is_outline_style_only_change(k text, a jsonb, b jsonb)
returns boolean language sql immutable set search_path='' as $$
select upper(coalesce(k,'')) in ('ARC_OUTLINE','CHAPTER_OUTLINE')
 and jsonb_typeof(a->'outlineUnits')='array'
 and jsonb_typeof(b->'outlineUnits')='array'
 and (a-'outlineUnits'-'chapters')=(b-'outlineUnits'-'chapters')
 and (select coalesce(jsonb_agg(
     case when upper(k)='CHAPTER_OUTLINE'
       then u.value-array['summary','beats','continuityAfter','hook']::text[]
       else u.value-'summary' end order by u.n),'[]'::jsonb)
   from jsonb_array_elements(a->'outlineUnits') with ordinality u(value,n))
 = (select coalesce(jsonb_agg(
     case when upper(k)='CHAPTER_OUTLINE'
       then u.value-array['summary','beats','continuityAfter','hook']::text[]
       else u.value-'summary' end order by u.n),'[]'::jsonb)
   from jsonb_array_elements(b->'outlineUnits') with ordinality u(value,n))
 and (case when upper(k)='ARC_OUTLINE' then a->'chapters'=b->'chapters'
             or (a->'chapters' is null and b->'chapters' is null)
     else jsonb_typeof(a->'chapters')='array'
      and jsonb_typeof(b->'chapters')='array'
      and (select coalesce(jsonb_agg(
          x.value-array['beats','continuityAfter','hook']::text[] order by x.n),'[]'::jsonb)
          from jsonb_array_elements(a->'chapters') with ordinality x(value,n))
       = (select coalesce(jsonb_agg(
          x.value-array['beats','continuityAfter','hook']::text[] order by x.n),'[]'::jsonb)
          from jsonb_array_elements(b->'chapters') with ordinality x(value,n))
     end);
$$;

revoke execute on function public.is_outline_style_only_change(text, jsonb, jsonb)
  from public, anon, authenticated;
