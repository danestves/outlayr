import { LANGUAGES } from "@outlayr/shared/i18n";
import type { ReactNode } from "react";

import { Citable } from "@/components/citable";
import { HubTrail } from "@/components/hub-trail";
import { Icon } from "@/components/icon";
import { LocalizedLink } from "@/components/localized-link";
import { useIntlayer, useLocale } from "@/lib/intlayer";
import { CONTAINER } from "@/lib/layout";
import type { Post as PostData } from "@/lib/posts";
import { postDay } from "@/lib/posts";
import { SOURCE_URL } from "@/lib/site";

type Post = Omit<PostData, "body" | "entry"> & {
    next: { slug: string; title: string } | null;
    published: string;
};

function Shift({ figure }: { figure: NonNullable<PostData["figure"]> }) {
    return (
        <p className="mt-12 flex flex-wrap items-end gap-x-8 gap-y-4 font-mono">
            <span>
                <del className="text-muted text-4xl tracking-tighter decoration-2 md:text-5xl">{figure.from.value}</del>
                <span className="text-muted mt-2 block text-xs">{figure.from.label}</span>
            </span>
            <span>
                <ins className="text-tint text-6xl font-medium tracking-tighter no-underline md:text-8xl">
                    {figure.to.value}
                </ins>
                <span className="text-muted mt-2 block text-xs">{figure.to.label}</span>
            </span>
        </p>
    );
}

export function BlogPost({ children, post }: { children: ReactNode; post: Post }) {
    const blog = useIntlayer("blog");
    const { locale } = useLocale();
    const { date } = LANGUAGES[locale];
    const day = postDay(post.date);

    return (
        <main className={`${CONTAINER} pt-10 pb-24 lg:pt-14`} id="main">
            <article className="mx-auto mt-16 max-w-[680px]">
                <header data-reveal>
                    <HubTrail hub="/blog" />
                    <h1 className="mt-6 text-4xl font-semibold tracking-tighter text-balance md:text-5xl">
                        {post.title}
                    </h1>
                    <Citable className="text-muted mt-6" />
                    <p className="text-muted mt-6 font-mono text-xs">
                        Daniel Esteves ·{" "}
                        <time dateTime={post.date}>
                            {day.toLocaleDateString(date, {
                                day: "numeric",
                                month: "short",
                                timeZone: "UTC",
                                weekday: "short",
                                year: "numeric",
                            })}
                        </time>{" "}
                        · {blog.minutes({ minutes: String(post.minutes) })}
                    </p>
                    {post.figure ? <Shift figure={post.figure} /> : null}
                </header>
                <div className="post-body mt-12">{children}</div>
                {post.faq.length > 0 ? (
                    <section aria-labelledby="questions" className="border-foreground mt-16 border-t">
                        <h2 className="text-muted py-4 font-mono text-xs font-normal" id="questions">
                            {blog.questions}
                        </h2>
                        <div className="border-border divide-border divide-y border-y">
                            {post.faq.map((item) => (
                                <div className="py-6" key={item.question}>
                                    <h3 className="text-lg font-semibold">{item.question}</h3>
                                    <p className="text-muted mt-2">{item.answer}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                ) : null}
                {post.shipped.length > 0 ? (
                    <section aria-labelledby="shipped" className="border-foreground mt-16 border-t">
                        <h2 className="text-muted py-4 font-mono text-xs font-normal" id="shipped">
                            {blog.shipped}
                        </h2>
                        <ul>
                            {post.shipped.map((change) => (
                                <li key={change.pr}>
                                    <a
                                        className="fluid border-border hover:text-tint grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-4 border-b py-3"
                                        href={`${SOURCE_URL}/pull/${change.pr}`}
                                    >
                                        <span className="font-mono text-sm">#{change.pr}</span>
                                        <span>{change.title}</span>
                                        <time className="text-muted font-mono text-xs" dateTime={change.date}>
                                            {postDay(change.date).toLocaleDateString(date, {
                                                day: "numeric",
                                                month: "short",
                                                timeZone: "UTC",
                                            })}
                                        </time>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </section>
                ) : null}
                {post.next ? (
                    <LocalizedLink
                        className="fluid border-border group mt-16 flex items-center justify-between gap-6 border-y py-5"
                        to={`/blog/${post.next.slug}`}
                    >
                        <span>
                            <span className="text-muted block font-mono text-xs">{blog.next}</span>
                            <span className="fluid group-hover:text-tint mt-1 block text-lg font-semibold tracking-tight">
                                {post.next.title}
                            </span>
                        </span>
                        <Icon className="fluid text-muted group-hover:translate-x-0.5" name="arrow-right" />
                    </LocalizedLink>
                ) : null}
            </article>
        </main>
    );
}
