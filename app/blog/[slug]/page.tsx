import type React from "react";
import { getPostBySlug, getAllPosts } from "@/lib/blog";
import { getBlogPostFromDb, getAllBlogPostsFromDb } from "@/lib/blog-db";
import { MDXRemote } from "next-mdx-remote/rsc";
import { notFound } from "next/navigation";
import Link from "next/link";
import BlogViewCounter from "@/components/BlogViewCounter";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// 表は記号のまま出ないように整形し、スマホでは横に動かせるようにする
const tableCell = { border: "1px solid #e0d8cf", padding: "0.6rem 0.75rem", verticalAlign: "top" as const, lineHeight: 1.7 };
const mdComponents = {
  // 題名はページ上部に出しているので、本文側の題名は出さない
  h1: () => null,
  h2: (props: React.ComponentProps<"h2">) => <h2 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#111", lineHeight: 1.6, margin: "2.75rem 0 0.9rem", paddingBottom: "0.5rem", borderBottom: "1px solid #e0d8cf" }}>{props.children}</h2>,
  h3: (props: React.ComponentProps<"h3">) => <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#111", lineHeight: 1.7, margin: "1.9rem 0 0.5rem" }}>{props.children}</h3>,
  p: (props: React.ComponentProps<"p">) => <p style={{ margin: "0 0 1.1rem" }}>{props.children}</p>,
  ul: (props: React.ComponentProps<"ul">) => <ul style={{ listStyle: "disc", paddingLeft: "1.4rem", margin: "0 0 1.25rem" }}>{props.children}</ul>,
  ol: (props: React.ComponentProps<"ol">) => <ol style={{ listStyle: "decimal", paddingLeft: "1.5rem", margin: "0 0 1.25rem" }}>{props.children}</ol>,
  a: (props: React.ComponentProps<"a">) => <a href={props.href} style={{ color: "#2f6b55", textDecoration: "underline", textUnderlineOffset: "3px", overflowWrap: "anywhere" }}>{props.children}</a>,
  table: (props: React.ComponentProps<"table">) => (
    <div tabIndex={0} role="region" aria-label="比較表" style={{ overflowX: "auto", margin: "1.25rem 0" }}>
      <table style={{ borderCollapse: "collapse", width: "100%", minWidth: "520px", fontSize: "0.88rem" }}>{props.children}</table>
    </div>
  ),
  th: (props: React.ComponentProps<"th">) => <th style={{ ...tableCell, background: "#f7f5f2", textAlign: "left", fontWeight: 700 }}>{props.children}</th>,
  td: (props: React.ComponentProps<"td">) => <td style={tableCell}>{props.children}</td>,
};

export const revalidate = 3600;
export const dynamicParams = true;

export async function generateStaticParams() {
  try {
    const filePosts = getAllPosts();
    const dbPosts = await getAllBlogPostsFromDb();
    const allPosts = [...filePosts, ...dbPosts];
    return allPosts.map(post => ({
      slug: post.slug,
    }));
  } catch (error) {
    console.error('[blog] generateStaticParams error:', error);
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dbPost = await getBlogPostFromDb(slug);
  const post = dbPost || getPostBySlug(slug);
  if (!post) return {};
  return {
    title: `${post.title} | SalonRink`,
    description: post.description,
    alternates: { canonical: `https://salonrink.com/blog/${slug}` },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const dbPost = await getBlogPostFromDb(slug);
  const post = dbPost || getPostBySlug(slug);
  console.log('[PostPage] Debug:', { slug, dbPost: dbPost ? { slug: dbPost.slug, hasImage: !!dbPost.image_url } : null, postHasImage: post ? !!post.image_url : null });
  if (!post) notFound();

  // 関連記事は DB + ファイルから取得
  const filePostsList = getAllPosts();
  const dbPostsList = await getAllBlogPostsFromDb();
  const allPosts = [...filePostsList, ...dbPostsList];
  const related = allPosts.filter(p => p.slug !== slug).slice(0, 3);

  return (
    <div style={{ maxWidth:"760px", margin:"0 auto", padding:"3rem 1rem" }}>
      {dbPost && <BlogViewCounter slug={slug} />}
      <div style={{ marginBottom:"1rem" }}>
        <Link href="/blog" style={{ fontSize:"0.75rem", color:"#888", textDecoration:"none", letterSpacing:"0.1em" }}>← ブログ一覧</Link>
      </div>
      <span style={{ fontSize:"0.72rem", background:"#f0ede8", color:"#555", padding:"3px 12px", letterSpacing:"0.1em" }}>{post.category}</span>
      <h1 style={{ fontFamily:"serif", fontSize:"clamp(1.4rem,4vw,2rem)", color:"#111", margin:"1rem 0 0.5rem", lineHeight:1.5, fontWeight:400 }}>{post.title}</h1>
      <div style={{ display:"flex", gap:"1.5rem", alignItems:"center", marginBottom:"2rem", paddingBottom:"1.5rem", borderBottom:"1px solid #e8e0d8" }}>
        <p style={{ fontSize:"0.75rem", color:"#aaa" }}>公開日：{post.date}</p>
      </div>

      <div style={{ background:"#f7f5f2", borderRadius:"4px", padding:"1.25rem 1.5rem", marginBottom:"2.5rem", borderLeft:"3px solid #111" }}>
        <p style={{ fontSize:"0.8rem", color:"#555", lineHeight:1.9 }}>
          <span style={{ fontWeight:700, color:"#111" }}>監修：</span>SalonRink 編集部<br />
          美容サロン経営者とITエンジニアが共同運営。サロン経営・LINE予約・顧客管理に関する実践的な情報を発信しています。
        </p>
      </div>

      {post.image_url && (
        <div style={{
          width: "100%",
          aspectRatio: "16/9",
          overflow: "hidden",
          borderRadius: "8px",
          margin: "1.5rem 0 2rem",
        }}>
          <img
            src={post.image_url}
            alt={post.title}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        </div>
      )}

      <div style={{ lineHeight:2.1, fontSize:"0.95rem", color:"#222" }}>
        {dbPost ? (
          <div className="prose-custom">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
              {post.content}
            </ReactMarkdown>
          </div>
        ) : (
          <MDXRemote source={post.content} components={mdComponents} options={{ mdxOptions: { remarkPlugins: [remarkGfm] } }} />
        )}
      </div>

      <div style={{ background:"#1a1a1a", borderRadius:"4px", padding:"2rem", margin:"3rem 0", textAlign:"center" }}>
        <p style={{ fontFamily:"serif", fontSize:"1rem", color:"#fff", marginBottom:"0.5rem", fontWeight:400 }}>SalonRinkを無料で始める</p>
        <p style={{ fontSize:"0.82rem", color:"rgba(255,255,255,0.55)", marginBottom:"1.5rem", lineHeight:1.8 }}>
          LINE会員証・来店前メモ・髪の記録が0円の「PASS」で使えます
        </p>
        <a href="/register"
          style={{ display:"inline-block", background:"#fff", color:"#111", padding:"12px 40px", fontSize:"0.82rem", letterSpacing:"0.15em", textDecoration:"none", fontWeight:700 }}>
          無料で始める
        </a>
      </div>

      {related.length > 0 && (
        <div style={{ marginTop:"3rem", paddingTop:"2rem", borderTop:"1px solid #e8e0d8" }}>
          <p style={{ fontSize:"0.68rem", letterSpacing:"0.2em", color:"#888", marginBottom:"1.5rem" }}>— 関連記事</p>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))", gap:"1.5rem" }}>
            {related.map(p => (
              <Link key={p.slug} href={`/blog/${p.slug}`} style={{ textDecoration:"none" }}>
                <div style={{ borderTop:"2px solid #111", paddingTop:"1rem" }}>
                  <p style={{ fontSize:"0.68rem", color:"#888", marginBottom:"0.5rem", letterSpacing:"0.1em" }}>{p.category}</p>
                  <p style={{ fontSize:"0.88rem", color:"#111", lineHeight:1.6, fontFamily:"serif" }}>{p.title}</p>
                  <p style={{ fontSize:"0.72rem", color:"#bbb", marginTop:"0.5rem" }}>{p.date}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
