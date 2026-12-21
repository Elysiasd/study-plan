import { Page, Section, Segmented, useState } from "./kit";

type Briefing = {
  title: string;
  summary: string;
  learn: string;
  updatedAt?: string;
  stories: {
    category: string;
    title: string;
    text: string;
    detail?: string;
    related?: { source: string; url: string };
    source: string;
    url: string;
    date: string;
  }[];
  lesson: {
    heading: string;
    intro: string;
    examples: { label: string; values: number[]; result: string }[];
    unit: string;
    question: string;
    answer: string;
    reference: string;
    url: string;
  };
  review?: { id: string; topic: string; takeaway: string }[];
};

export default function Brief({ issue }: { issue: Briefing }) {
  const { stories, lesson, review } = issue;
  const [tab, setTab] = useState("全部");
  const [mode, setMode] = useState(lesson.examples[0].label);
  const example = lesson.examples.find((x) => x.label === mode)!;
  const max = Math.max(...lesson.examples.flatMap((x) => x.values));
  return (
    <Page title={issue.title} summary={issue.summary}>
      {issue.updatedAt && (
        <time className="edition-time" dateTime={issue.updatedAt}>
          本站更新 · {issue.updatedAt.slice(0, 16).replace("T", " ")}
          （北京时间）
        </time>
      )}
      <Segmented
        options={["全部", ...new Set(stories.map((x) => x.category)), "一学"]}
        value={tab}
        onChange={setTab}
      />
      <div className="brief">
        {stories
          .filter((x) => tab === "全部" || tab === x.category)
          .map((x) => (
            <section key={x.url}>
              <div className="byline">
                <b>{x.category}</b>
                <time dateTime={x.date}>原文 {x.date}</time>
                <a href={x.url} target="_blank" rel="noopener noreferrer">
                  {x.source} ↗
                </a>
              </div>
              <h2>{x.title}</h2>
              <p>{x.text}</p>
              {x.detail && <p>{x.detail}</p>}
              {x.related && (
                <a
                  className="story-source"
                  href={x.related.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {x.related.source} ↗
                </a>
              )}
            </section>
          ))}
      </div>
      {(tab === "全部" || tab === "一学") && (
        <Section
          heading={
            (review ? "本周复盘" : "AI 每日一学") + " · " + lesson.heading
          }
        >
          <p>{lesson.intro}</p>
          {review?.map((x) => (
            <p key={x.id}>
              <a href={x.id + ".html"}>{x.topic} →</a>　{x.takeaway}
            </p>
          ))}
          <div className="lab">
            <Segmented
              options={lesson.examples.map((x) => x.label)}
              value={mode}
              onChange={setMode}
            />
            <small>示例数据 · {lesson.unit}</small>
            <div className="plot" aria-hidden="true">
              {example.values.map((v, i) => (
                <span key={i} style={{ height: (72 * v) / max + "%" }}>
                  <b>{v}</b>
                </span>
              ))}
            </div>
            <p aria-live="polite">{example.result}</p>
          </div>
          <details className="quiz">
            <summary>自测：{lesson.question}</summary>
            <p>{lesson.answer}</p>
          </details>
          <p>
            <a href={lesson.url} target="_blank" rel="noopener noreferrer">
              延伸阅读 · {lesson.reference} ↗
            </a>
          </p>
        </Section>
      )}
    </Page>
  );
}
