"""ClinicalTrials.gov protocol URLs use the filename from largeDocs."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src" / "fetchers"))

from clinical_trials_pdf import ClinicalTrialsFetcher


def _fetcher() -> ClinicalTrialsFetcher:
    return ClinicalTrialsFetcher(
        {
            "name": "clinical_trials",
            "api": {
                "base_url": "https://clinicaltrials.gov",
                "search_endpoint": "/api/v2/studies",
                "pdf_patterns": {
                    "protocol": "https://cdn.clinicaltrials.gov/large-docs/{last_two}/{nct_id}/{filename}",
                    "results": "https://cdn.clinicaltrials.gov/large-docs/{last_two}/{nct_id}/{filename}",
                },
                "timeout_seconds": 30,
                "max_retries": 3,
                "user_agent": "test",
            },
            "rate_limit": {
                "calls_per_minute": 10,
                "concurrency": 1,
                "burst_size": 1,
            },
            "storage": {},
            "metadata": {},
        }
    )


def test_protocol_url_uses_the_api_filename() -> None:
    fetcher = _fetcher()
    fetcher._index_documents(
        "NCT07058480",
        {
            "documentSection": {
                "largeDocumentModule": {
                    "largeDocs": [
                        {
                            "label": "Study Protocol and Statistical Analysis Plan",
                            "filename": "Prot_SAP_000.pdf",
                        },
                        {"label": "Informed Consent Form", "filename": "ICF_001.pdf"},
                    ]
                }
            }
        },
    )

    assert fetcher.preview_url("NCT07058480", "protocol") == (
        "https://cdn.clinicaltrials.gov/large-docs/80/NCT07058480/Prot_SAP_000.pdf"
    )


def test_consent_form_is_not_a_protocol() -> None:
    fetcher = _fetcher()
    fetcher._index_documents(
        "NCT00000001",
        {
            "documentSection": {
                "largeDocumentModule": {
                    "largeDocs": [
                        {"label": "Informed Consent Form", "filename": "ICF_001.pdf"}
                    ]
                }
            }
        },
    )

    assert fetcher.preview_url("NCT00000001", "protocol") == (
        "<no protocol document for NCT00000001>"
    )


def test_protocol_filter_is_added_once() -> None:
    fetcher = _fetcher()

    assert fetcher._with_protocol_filter("cancer immunotherapy") == (
        "(cancer immunotherapy) AND AREA[LargeDocHasProtocol]true"
    )
    assert (
        fetcher._with_protocol_filter("AREA[LargeDocHasProtocol]true")
        == "AREA[LargeDocHasProtocol]true"
    )
