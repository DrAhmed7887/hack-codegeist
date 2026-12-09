// src/forge/dashboard.jsx
//
// UI Kit 2 (@forge/react) dashboard for the jira:globalPage module.
// Calls the resolver functions in resolver.js through @forge/bridge `invoke`.
// This file is syntax-checked offline (tests/integrity.test.js) but only renders
// inside Jira, so it is exercised after the human-run `forge deploy`.

import React, { useEffect, useState } from "react";
import ForgeReconciler, { Box, Button, Checkbox, Heading, Inline, Lozenge, SectionMessage, Stack, Strong, Text, Textfield } from "@forge/react";
import { invoke } from "@forge/bridge";

const PRIORITY_APPEARANCE = { P1: "removed", P2: "inprogress", P3: "default", review_needed: "moved" };
const prio = (p) => (p ?? "").split("-")[0] || "none";

function SummaryBar({ s, poll }) {
  return (
    <Stack space="space.100">
      <Inline space="space.200" alignBlock="center">
        <Lozenge appearance="removed" isBold>Class I / P1 pending: {s.pending_p1}</Lozenge>
        <Lozenge appearance="inprogress" isBold>Class II / P2 pending: {s.pending_p2}</Lozenge>
        <Lozenge appearance="default" isBold>Class III / P3 pending: {s.pending_p3}</Lozenge>
        <Text>Matched assets: <Strong>{s.matched_assets}</Strong></Text>
        <Text>Escalated: <Strong>{s.escalated}</Strong></Text>
        <Text>Blocked unsafe escalations: <Strong>{s.blocked_unsafe_escalations}</Strong></Text>
      </Inline>
      <SectionMessage appearance={s.rules_status === "pending_signoff" ? "warning" : "success"} title={`Rules: ${s.rules_status}`}>
        <Text>{s.rules_banner}</Text>
      </SectionMessage>
      {poll ? <Text>Last poll {poll.last_poll_at}: {poll.recalls_fetched} recalls fetched, {poll.drafts_created} new drafts, {poll.jira_issues_created} Jira issues created automatically.</Text> : <Text>No poll has run yet.</Text>}
    </Stack>
  );
}

function DraftCard({ d, approver, setApprover, onResult }) {
  const [verified, setVerified] = useState(false);
  const [reason, setReason] = useState("");
  const [explain, setExplain] = useState(null);
  const pending = d.status === "draft_awaiting_approval";
  const act = async (fn, payload) => onResult(await invoke(fn, payload));

  return (
    <Box padding="space.150" xcss={{ borderStyle: "solid", borderWidth: "border.width", borderColor: "color.border" }}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={PRIORITY_APPEARANCE[prio(d.priority)] ?? "default"} isBold>{d.priority ?? "no priority"}</Lozenge>
          <Lozenge appearance={d.key === "product_code_and_firm" ? "moved" : "success"}>{d.key}</Lozenge>
          <Lozenge>{d.status}</Lozenge>
          {d.jira_issue_key ? <Lozenge appearance="success">{d.jira_issue_key}</Lozenge> : null}
        </Inline>
        <Text><Strong>{d.recall.product_res_number}</Strong> · {d.recall.recalling_firm} → asset <Strong>{d.asset.asset_id}</Strong> ({d.asset.device_name}), {d.asset.location}, {d.asset.department}</Text>
        {d.review_needed ? <SectionMessage appearance="warning" title="Weak match: manual identity review mandatory"><Text>Only product code and firm matched. Confirm the physical device before approving.</Text></SectionMessage> : null}
        {d.classification_review_needed ? <SectionMessage appearance="warning" title="Recall classification unavailable: review needed"><Text>openFDA has no classification for this recall yet. Check the Class on FDA before setting urgency; this is not a low-priority item.</Text></SectionMessage> : null}
        {pending ? (
          <Stack space="space.100">
            <Textfield isRequired name="approver" placeholder="Named biomedical engineer / pharmacist" value={approver} onChange={(e) => setApprover(e.target.value)} />
            {d.review_needed ? <Checkbox label="I verified by hand that this physical device is the recalled product" isChecked={verified} onChange={() => setVerified(!verified)} /> : null}
            <Inline space="space.100">
              <Button appearance="primary" onClick={() => act("approveAndEscalateDraft", { draftId: d.id, approverName: approver, decision: "approved", manualIdentityVerified: verified })}>Approve & Create Jira Ticket</Button>
              <Textfield name="reason" placeholder="Reason (to reject)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button onClick={() => act("rejectDraft", { draftId: d.id, approverName: approver, reason })}>Reject</Button>
              <Button onClick={async () => setExplain(await invoke("explainDraft", { draftId: d.id }))}>Explain with Rovo action</Button>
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
  const [approver, setApprover] = useState("");
  const [message, setMessage] = useState(null);

  const refresh = async () => setState(await invoke("getDashboardState"));
  useEffect(() => { refresh(); }, []);
  const onResult = async (r) => {
    setMessage(r);
    await refresh();
  };

  if (!state) return <Text>Loading RecallRouter…</Text>;
  const pending = state.drafts.filter((d) => d.status === "draft_awaiting_approval");
  const done = state.drafts.filter((d) => d.status !== "draft_awaiting_approval");

  return (
    <Stack space="space.200">
      <Heading as="h2">RecallRouter: FDA recall queue</Heading>
      <SummaryBar s={state.summary} poll={state.poll_state} />
      <Inline space="space.100">
        <Button onClick={async () => onResult(await invoke("runPollNow"))}>Poll openFDA now</Button>
        <Button appearance="warning" onClick={async () => onResult(await invoke("testSafetyGate", { scenario: "missing_approver" }))}>Test Safety Gate: Attempt Unapproved Escalation</Button>
        <Button appearance="warning" onClick={async () => onResult(await invoke("testSafetyGate", { scenario: "unverified_product_code" }))}>Test Safety Gate: Unverified Product-Code Match</Button>
      </Inline>
      {message ? (
        <SectionMessage appearance={message.blocked ? "error" : "success"} title={message.blocked ? `BLOCKED (${message.gate})` : "Done"}>
          <Text>{message.message ?? (message.issue?.key ? `Jira issue ${message.issue.key} created.` : JSON.stringify(message))}</Text>
        </SectionMessage>
      ) : null}
      <Heading as="h3">Pending work-order drafts ({pending.length})</Heading>
      {pending.length === 0 ? <Text>No drafts awaiting approval. Poll openFDA to look for new matches.</Text> : null}
      {pending.map((d) => <DraftCard key={d.id} d={d} approver={approver} setApprover={setApprover} onResult={onResult} />)}
      <Heading as="h3">Processed ({done.length})</Heading>
      {done.map((d) => <DraftCard key={d.id} d={d} approver={approver} setApprover={setApprover} onResult={onResult} />)}
      <Heading as="h3">Immutable audit and safety-block log</Heading>
      {state.audit.map((e) => (
        <Text key={e.seq}>#{e.seq} {e.at} · <Strong>{e.type}</Strong>{e.gate ? ` (${e.gate})` : ""} {e.draft_id ?? ""} {e.approver ? `· ${e.approver}` : ""}</Text>
      ))}
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
