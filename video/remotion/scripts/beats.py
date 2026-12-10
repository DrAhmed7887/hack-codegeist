"""Narration beats for the RecallRouter demo film (single source of truth).

Each beat is one ElevenLabs request. Each segment is one burnt-in caption:
`cap` is the exact on-screen caption (hand-written), `tts` is what the voice
reads (tricky tokens spelled out). Segment boundaries map to word indices in
the concatenated tts text, so caption timing comes from the word timestamps.
Every number below is copied from eval/results/eval_v1.json,
eval/results/holdout_v1.json, CLAIMS.md or `npm test` (see STORYBOARD.md).
"""

BEATS = [
    {
        "id": "b01_cold",
        "segments": [
            {"cap": "A recall of a Class I device arrives.", "tts": "A recall of a Class One device arrives."},
            {"cap": "Its device identifiers are buried in free text.", "tts": "Its device identifiers are buried in free text."},
            {"cap": "openFDA lists 5,096 device recalls", "tts": "Open F-D-A lists five thousand and ninety-six device recalls"},
            {"cap": "from January 2025 to November 2026.", "tts": "from January 2025 to November 2026."},
        ],
    },
    {
        "id": "b02_name",
        "segments": [
            {"cap": "RecallRouter is for hospital biomedical engineering managers.", "tts": "RecallRouter is for hospital biomedical engineering managers."},
            {"cap": "It matches each recall to the device fleet", "tts": "It matches each recall to the device fleet"},
            {"cap": "and drafts the Jira work order.", "tts": "and drafts the Jira work order."},
            {"cap": "Nothing reaches Jira until a named engineer approves.", "tts": "Nothing reaches Jira until a named engineer approves."},
        ],
    },
    {
        "id": "b03_refusal",
        "segments": [
            {"cap": "So start with what it refuses to do.", "tts": "So start with what it refuses to do."},
            {"cap": "Escalate a draft with no approver:", "tts": "Escalate a draft with no approver:"},
            {"cap": "blocked. Approver required.", "tts": "blocked. Approver required."},
            {"cap": "No Jira call was made, and the attempt is logged.", "tts": "No Jira call was made, and the attempt is logged."},
            {"cap": "Now a weak product-code match nobody verified by hand:", "tts": "Now, a weak product-code match that nobody verified by hand:"},
            {"cap": "blocked again. Manual identity verification required.", "tts": "blocked again. Manual identity verification required."},
            {"cap": "Across 216 offline drafts from 200 real recalls,", "tts": "Across two hundred and sixteen offline drafts, from two hundred real recalls,"},
            {"cap": "zero Jira issues were created automatically.", "tts": "zero Jira issues were created automatically."},
        ],
    },
    {
        "id": "b04_rovo",
        "segments": [
            {"cap": "Drafts are sorted by the FDA recall class.", "tts": "Drafts are sorted by the F-D-A recall class."},
            {"cap": "A Class I recall is P1, same day; unknown class goes to review.", "tts": "A Class One recall is P-one, same day. An unknown class goes to human review."},
            {"cap": "This one matched on the exact UDI-DI, the strongest key.", "tts": "This one matched on the exact U-D-I D-I, the strongest key."},
            {"cap": "Explain with Rovo runs the explain-recall-match action.", "tts": "Explain with Rovo runs the explain recall match action."},
            {"cap": "It returns why it matched, the priority rule,", "tts": "It returns why it matched, the priority rule,"},
            {"cap": "and a Biomed checklist for the engineer.", "tts": "and a biomed checklist for the engineer."},
            {"cap": "Code decides. Rovo explains. Zero Forge LLM calls.", "tts": "Code decides. Rovo explains. Zero Forge L-L-M calls."},
        ],
    },
    {
        "id": "b05_extract",
        "segments": [
            {"cap": "The same extractor runs in the page, offline.", "tts": "The same extractor runs right in the page, offline."},
            {"cap": "A UDI-DI/GTIN list.", "tts": "A U-D-I D-I and G-tin list."},
            {"cap": "A typo: UID/DI.", "tts": "A typo: U-I-D slash D-I."},
            {"cap": "An HIBC barcode string.", "tts": "An H-I-B-C barcode string."},
            {"cap": "The counter-case: \u201cUDI-DI: None\u201d returns no UDI-DI.", "tts": "And the counter-case: U-D-I D-I, None, returns no U-D-I D-I."},
            {"cap": "Keys run in a fixed order: UDI-DI, then catalog or model,", "tts": "Keys run in a fixed order: U-D-I D-I, then catalog or model,"},
            {"cap": "then product code plus firm: weak, never auto-routed.", "tts": "then product code plus firm, which is weak, and never auto-routed."},
        ],
    },
    {
        "id": "b06_approve",
        "segments": [
            {"cap": "Only a named human unlocks Jira.", "tts": "Only a named human unlocks Jira."},
            {"cap": "The engineer enters their name and approves.", "tts": "The engineer enters their name, and approves."},
            {"cap": "Now the app builds the Jira REST v3 request", "tts": "Now the app builds the Jira REST v-three request,"},
            {"cap": "with an ADF evidence body.", "tts": "with an A-D-F evidence body."},
            {"cap": "This is the offline harness. Live Forge deploy is pending.", "tts": "This is the offline harness. The live Forge deploy is still pending."},
        ],
    },
    {
        "id": "b07_proof",
        "segments": [
            {"cap": "Every number here comes from a committed eval file.", "tts": "Every number here comes from a committed eval file."},
            {"cap": "26 of 26 UDI-bearing recalls, on the dev set it was tuned on.", "tts": "Twenty-six of twenty-six U-D-I-bearing recalls, on the dev set it was tuned on."},
            {"cap": "35 of 35 non-circular matching cases.", "tts": "Thirty-five of thirty-five non-circular matching cases."},
            {"cap": "13 of 15 on an untuned blind holdout.", "tts": "Thirteen of fifteen on an untuned blind holdout."},
            {"cap": "Zero false matches. 83 of 83 tests pass.", "tts": "Zero false matches. And eighty-three of eighty-three tests pass."},
        ],
    },
    {
        "id": "b08_limit",
        "segments": [
            {"cap": "And here is what it misses.", "tts": "And here is what it misses."},
            {"cap": "Labels it had never seen: \u201cDevice Identifier (DI):\u201d", "tts": "Labels it had never seen. Device Identifier, D-I,"},
            {"cap": "and \u201cCat. No.\u201d returned none.", "tts": "and Cat number, returned none."},
            {"cap": "The holdout and the 500-asset fleet are synthetic,", "tts": "The holdout and the five-hundred-asset fleet are synthetic,"},
            {"cap": "the rules are signed but not yet validated on a real fleet,", "tts": "the rules are signed, but not yet validated on a real fleet,"},
            {"cap": "and it runs offline until the live Atlassian Cloud deploy.", "tts": "and it runs offline until the live Atlassian Cloud deploy."},
        ],
    },
    {
        "id": "b09_close",
        "segments": [
            {"cap": "RecallRouter: 35 of 35 matching, 13 of 15 blind,", "tts": "RecallRouter. Thirty-five of thirty-five matching. Thirteen of fifteen blind."},
            {"cap": "zero false matches. The demo opens offline, no keys.", "tts": "Zero false matches. The demo opens offline, with no keys."},
        ],
    },
]


def beat_tts(beat):
    return " ".join(s["tts"] for s in beat["segments"])
