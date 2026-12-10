// src/forge/dashboard.jsx
//
// UI Kit 2 (@forge/react) dashboard for the jira:globalPage module.
// Calls the resolver functions in resolver.js through @forge/bridge `invoke`.
// This file is syntax-checked offline (tests/integrity.test.js) but only renders
// inside Jira, so it is exercised after the human-run `forge deploy`.

import React, { useEffect, useState } from "react";
import ForgeReconciler, { Box, Button, Checkbox, Heading, Inline, Link, Lozenge, SectionMessage, Spinner, Stack, Strong, Text, Textfield, xcss } from "@forge/react";
import { invoke } from "@forge/bridge";
import { capDrafts, describeResult, jiraBrowsePath } from "./dashboard_model.js";

const PRIORITY_APPEARANCE = { P1: "removed", P2: "inprogress", P3: "default", review_needed: "moved" };
const CARD_STYLE = xcss({ borderStyle: "solid", borderWidth: "border.width", borderColor: "color.border" });
const prio = (p) => (p ?? "").split("-")[0] || "none";

function SummaryBar({ s, poll, demo }) {
  return (
    <Stack space="space.100">
      <Inline space="space.200" alignBlock="center" shouldWrap>
        <Lozenge appearance="removed" isBold>Class I / P1 pending: {s.pending_p1}</Lozenge>
        <Lozenge appearance="inprogress" isBold>Class II / P2 pending: {s.pending_p2}</Lozenge>
        <Lozenge appearance="default" isBold>Class III / P3 pending: {s.pending_p3}</Lozenge>
        <Lozenge appearance="moved" isBold>Review needed (class unknown): {s.pending_unprioritised}</Lozenge>
        <Text>Matched assets: <Strong>{s.matched_assets}</Strong></Text>
        <Text>Escalated: <Strong>{s.escalated}</Strong></Text>
        <Text>Blocked unsafe escalations: <Strong>{s.blocked_unsafe_escalations}</Strong></Text>
      </Inline>
      <SectionMessage appearance={s.rules_status === "pending_signoff" ? "warning" : "success"} title={`Rules: ${s.rules_status}`}>
        <Text>{s.rules_banner}</Text>
      </SectionMessage>
      {poll ? <Text>Last poll {poll.last_poll_at}: {poll.recalls_fetched} recalls fetched, {poll.drafts_created} new drafts, {poll.jira_issues_created} Jira issues created automatically.</Text> : <Text>No poll has run yet.</Text>}
      {demo ? <Text>Demo batch (bundled snapshot, no network) ran {demo.ran_at}: {demo.recalls_processed} real openFDA recalls posted {demo.posted_from} to {demo.posted_to}, {demo.drafts_created} new drafts, {demo.duplicates_skipped} duplicates skipped.</Text> : null}
    </Stack>
  );
}

function DraftCard({ d, approver, onResult }) {
  const [verified, setVerified] = useState(false);
  const [labelChecked, setLabelChecked] = useState(false);
  const [reason, setReason] = useState("");
  const [explain, setExplain] = useState(null);
  const pending = d.status === "draft_awaiting_approval";
  const [busy, setBusy] = useState(false);
  const act = async (fn, payload) => {
    setBusy(true);
    try {
      await onResult(await invoke(fn, payload));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box padding="space.150" xcss={CARD_STYLE}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={PRIORITY_APPEARANCE[prio(d.priority)] ?? "default"} isBold>{d.priority ?? "no priority"}</Lozenge>
          <Lozenge appearance={d.key === "product_code_and_firm" ? "moved" : "success"}>{d.key}</Lozenge>
          <Lozenge>{d.status}</Lozenge>
          {d.jira_issue_key ? <Link href={jiraBrowsePath(d.jira_issue_key)} openNewTab>{d.jira_issue_key}</Link> : null}
        </Inline>
        <Text><Strong>{d.recall.product_res_number}</Strong> · {d.recall.recalling_firm} → asset <Strong>{d.asset.asset_id}</Strong> ({d.asset.device_name}), {d.asset.location}, {d.asset.department}</Text>
        {d.review_needed ? <SectionMessage appearance="warning" title="Weak match: manual identity review mandatory"><Text>Only product code and firm matched. Confirm the physical device before approving.</Text></SectionMessage> : null}
        {d.classification_review_needed ? <SectionMessage appearance="warning" title="Recall classification unavailable: review needed"><Text>openFDA has no classification for this recall yet. Check the Class on FDA before setting urgency; this is not a low-priority item.</Text></SectionMessage> : null}
        {pending ? (
          <Stack space="space.100">
            <Text>Approving as <Strong>{approver ?? "…"}</Strong> (your signed-in Jira account, recorded in the audit log)</Text>
            <Checkbox label="I have checked the physical device label / manufacturer notice" isChecked={labelChecked} onChange={() => setLabelChecked(!labelChecked)} />
            {d.review_needed ? <Checkbox label="I verified by hand that this physical device is the recalled product" isChecked={verified} onChange={() => setVerified(!verified)} /> : null}
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <Button appearance="primary" isDisabled={busy || !labelChecked || (d.review_needed && !verified)} onClick={() => act("approveAndEscalateDraft", { draftId: d.id, decision: "approved", manualIdentityVerified: verified, physicalLabelChecked: labelChecked })}>{busy ? "Working…" : "Approve & Create Jira Ticket"}</Button>
              <Textfield name="reason" placeholder="Reason (to reject)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button isDisabled={busy} onClick={() => act("rejectDraft", { draftId: d.id, reason })}>Reject</Button>
              <Button isDisabled={busy} onClick={async () => setExplain(await invoke("explainDraft", { draftId: d.id }))}>Explain with Rovo action</Button>
              {busy ? <Spinner label="Working…" /> : null}
            </Inline>
          </Stack>
        ) : null}
        {explain ? (
          <SectionMessage title={`Why ${explain.match_key}`}>
            <Text>{explain.why}</Text>
            <Text>Priority rule: {explain.priority_rule?.rule}</Text>
            {(explain.recommended_checklist ?? []).map((c, i) => <Text key={i}>• {c}</Text>)}
          </SectionMessage>
        ) : null}
      </Stack>
    </Box>
  );
}

function App() {
  const [state, setState] = useState(null);
  const [approver, setApprover] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => setState(await invoke("getDashboardState"));
  useEffect(() => {
    refresh();
    invoke("getCurrentApprover").then((r) => setApprover(r?.signedIn ? r.displayName : "(not signed in: approval will be blocked)"));
  }, []);
  const onResult = async (r) => {
    setMessage(r);
    await refresh();
  };
  const run = async (fn, payload) => {
    setBusy(true);
    try {
      await onResult(await invoke(fn, payload));
    } finally {
      setBusy(false);
    }
  };

  if (!state) return <Spinner label="Loading RecallRouter…" />;
  const banner = message ? describeResult(message) : null;
  const pending = capDrafts(state.drafts.filter((d) => d.status === "draft_awaiting_approval"));
  const done = capDrafts(state.drafts.filter((d) => d.status !== "draft_awaiting_approval"));

  return (
    <Stack space="space.200">
      <Heading as="h2">RecallRouter: FDA recall queue</Heading>
      <SummaryBar s={state.summary} poll={state.poll_state} demo={state.demo_batch_state} />
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button isDisabled={busy} onClick={() => run("runPollNow")}>Poll openFDA now</Button>
        <Button isDisabled={busy} onClick={() => run("loadDemoBatch")}>Load demo batch</Button>
        <Button isDisabled={busy} appearance="warning" onClick={() => run("testSafetyGate", { scenario: "missing_approver" })}>Test gate: no approver</Button>
        <Button isDisabled={busy} appearance="warning" onClick={() => run("testSafetyGate", { scenario: "unverified_product_code" })}>Test gate: unverified match</Button>
        {busy ? <Spinner label="Working…" /> : null}
      </Inline>
      {busy ? <Text>Working… this can take 5-10 seconds.</Text> : null}
      {banner ? (
        <SectionMessage appearance={banner.appearance} title={banner.title}>
          <Text>
            {banner.issueKey ? <Link href={jiraBrowsePath(banner.issueKey)} openNewTab>Jira issue {banner.issueKey}</Link> : null}
            {banner.text}
          </Text>
        </SectionMessage>
      ) : null}
      <Heading as="h3">Pending work-order drafts ({pending.total})</Heading>
      {pending.total === 0 ? <Text>No drafts awaiting approval. Poll openFDA, or load the bundled demo batch (a snapshot of 200 real openFDA recalls, no network).</Text> : null}
      {pending.note ? <Text>{pending.note} (P1 first, then P2, P3, review needed)</Text> : null}
      {pending.shown.map((d) => <DraftCard key={d.id} d={d} approver={approver} onResult={onResult} />)}
      <Heading as="h3">Processed ({done.total})</Heading>
      {done.note ? <Text>{done.note}</Text> : null}
      {done.shown.map((d) => <DraftCard key={d.id} d={d} approver={approver} onResult={onResult} />)}
      <Heading as="h3">Immutable audit and safety-block log</Heading>
      {state.audit.map((e) => (
        <Text key={e.seq}>#{e.seq} {e.at} · <Strong>{e.type}</Strong>{e.gate ? ` (${e.gate})` : ""} {e.draft_id ?? ""} {e.approver ? `· ${e.approver}` : ""}</Text>
      ))}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
