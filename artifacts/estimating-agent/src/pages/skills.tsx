import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpenText, Save } from "lucide-react";
import { useListSkills, getListSkillsQueryKey, useGetSkill, getGetSkillQueryKey, useUpdateSkill } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Tag, EmptyState, ErrorState, Rows, Field, errMsg } from "@/components/kit";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const ORDER = ["harness", "resolver", "specialist", "learning"];

export default function SkillsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListSkills();
  const [slug, setSlug] = useState("");
  const skill = useGetSkill(slug, { query: { enabled: !!slug, queryKey: getGetSkillQueryKey(slug) } });
  const upd = useUpdateSkill();
  const [content, setContent] = useState("");
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => { if (!slug && list.data?.length) setSlug(list.data[0].slug); }, [list.data, slug]);
  useEffect(() => { if (skill.data) { setContent(skill.data.content); setNote(""); } }, [skill.data?.slug, skill.data?.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = skill.data && content !== skill.data.content;
  const save = () => upd.mutate({ slug, data: { content, updatedBy: by, changeNote: note } }, {
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: getListSkillsQueryKey() });
      qc.setQueryData(getGetSkillQueryKey(slug), s);
      toast({ title: `${s.title} saved as v${s.version}` });
    },
    onError: (e) => toast({ title: "Save failed", description: errMsg(e), variant: "destructive" }),
  });

  return (
    <div className="space-y-6">
      <PageHeader sheet="S-02" title={<>Thin Harness <span className="font-serif-i font-normal text-steel">/ fat skills</span></>} subtitle="The harness is deliberately small. The judgment lives in these plain-language, versioned skill files. Edit them like a spec; every save is attributed and logged." />
      {list.isError ? <ErrorState onRetry={() => list.refetch()} /> : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
          <Panel code="S-02.1" title="Skill index" bodyClass="p-0">
            {list.isLoading ? <div className="p-4"><Rows n={10} h="h-10" /></div> : (list.data?.length ?? 0) === 0 ? <div className="p-4"><EmptyState title="No skills" /></div> : (
              <div>
                {ORDER.map((cat) => {
                  const items = list.data!.filter((s) => s.category === cat);
                  if (!items.length) return null;
                  return (
                    <div key={cat}>
                      <div className="label-caps border-b border-card-border bg-secondary/40 px-4 py-1.5">{cat}</div>
                      {items.map((s) => (
                        <button key={s.slug} onClick={() => setSlug(s.slug)} className={cn("flex w-full items-center gap-3 border-b border-card-border/60 px-4 py-2 text-left transition-colors", slug === s.slug ? "bg-primary text-primary-foreground" : "hover:bg-primary/[0.04]")} data-testid={`button-skill-${s.slug}`}>
                          <span className={cn("w-9 font-mono text-[10px] font-semibold", slug === s.slug ? "text-accent" : "text-accent")}>{s.agentCode}</span>
                          <span className="flex-1 text-[13px]">{s.title}</span>
                          <span className="font-mono text-[10px] opacity-60">v{s.version}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
          <div>
            {!slug || skill.isLoading ? <Rows n={1} h="h-[480px]" /> : skill.isError || !skill.data ? <ErrorState onRetry={() => skill.refetch()} /> : (
              <Panel code={skill.data.agentCode} title={skill.data.title} actions={<><Tag>{skill.data.category}</Tag><Tag tone="ink">v{skill.data.version}</Tag></>}>
                <p className="mb-3 text-sm text-muted-foreground">{skill.data.description}</p>
                <div className="mb-2 font-mono text-[10px] text-muted-foreground">Last updated {dateTime(skill.data.updatedAt)} · {content.length.toLocaleString()} chars</div>
                <Textarea value={content} onChange={(e) => setContent(e.target.value)} className="min-h-[440px] resize-y bg-background/60 font-mono text-[12.5px] leading-relaxed" spellCheck={false} data-testid="input-skill-content" />
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-[200px_1fr_auto] md:items-end">
                  <Field label="Updated by"><Input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Your name" data-testid="input-skill-by" /></Field>
                  <Field label="Change note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tightened sub-bid leveling exclusions" data-testid="input-skill-note" /></Field>
                  <div className="flex gap-2">
                    <Button variant="outline" disabled={!dirty} onClick={() => setContent(skill.data!.content)} data-testid="button-revert-skill">Revert</Button>
                    <Button disabled={!dirty || !by.trim() || note.trim().length < 3 || content.length < 10 || upd.isPending} onClick={save} data-testid="button-save-skill"><Save className="mr-1 h-4 w-4" />Save v{skill.data.version + 1}</Button>
                  </div>
                </div>
              </Panel>
            )}
            {!list.isLoading && !slug && <EmptyState icon={<BookOpenText className="h-5 w-5" />} title="Select a skill" />}
          </div>
        </div>
      )}
    </div>
  );
}
