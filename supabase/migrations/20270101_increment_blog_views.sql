-- ブログの閲覧数を1つ増やす。サイトのサーバー（service_role）だけが呼べる
create or replace function public.increment_blog_views(article_slug text)
returns void language sql security invoker set search_path = '' as $$
  update public.blog_articles set views = coalesce(views, 0) + 1 where slug = article_slug;
$$;
revoke all on function public.increment_blog_views(text) from public, anon, authenticated;
grant execute on function public.increment_blog_views(text) to service_role;
