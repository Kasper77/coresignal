"""Owner setup for CoreSignal. Preview by default. Never changes visibility."""
import argparse
import json
import subprocess
import sys

REPO = "repos/Kasper77/coresignal"
ACTIONS = "/actions/permissions"
PUBLIC = {"status": "enabled"}


def api(path, method="GET", body=None):
    cmd = ["gh", "api", "--hostname", "github.com", REPO + path, "-X", method]
    if body is not None:
        cmd.extend(["--input", "-"])
    result = subprocess.run(cmd, text=True, capture_output=True,
                            input=json.dumps(body) if body is not None else None)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f"{method} {path} failed")
    return json.loads(result.stdout) if result.stdout.strip() else {}


def configure(apply):
    repo = api("")
    if repo["full_name"] != "Kasper77/coresignal" or not repo["permissions"]["admin"]:
        raise RuntimeError("Run as a CoreSignal administrator.")
    errors = []

    def change(path, body=None, method="PUT"):
        print(method, REPO + path, json.dumps(body or {}))
        if not apply:
            return True
        try:
            api(path, method, body)
            return True
        except RuntimeError as err:
            errors.append(str(err))
            return False

    change("", dict(description="Daily engineering briefings on distributed systems, cybersecurity and software architecture.",
                    homepage="https://coresignal.pages.dev", has_projects=False,
                    has_wiki=False, has_discussions=False), "PATCH")
    topics = set(repo.get("topics", [])) | {"typescript", "rss", "nextjs", "postgresql", "engineering"}
    change("/topics", {"names": sorted(topics)})
    change("/vulnerability-alerts")
    change(ACTIONS + "/workflow", dict(default_workflow_permissions="read",
                                      can_approve_pull_request_reviews=False))
    change(ACTIONS + "/artifact-and-log-retention", {"days": 7})
    if change(ACTIONS, dict(enabled=True, allowed_actions="selected", sha_pinning_required=True)):
        change(ACTIONS + "/selected-actions", dict(
            github_owned_allowed=True, verified_allowed=False,
            patterns_allowed=["pnpm/action-setup@*", "cloudflare/wrangler-action@*",
                              "hashicorp/setup-terraform@*"]))
    if repo["private"]:
        print("Private repository. Repeat after publication for public fork and reporting controls.")
    else:
        change(ACTIONS + "/fork-pr-contributor-approval", {"approval_policy": "all_external_contributors"})
        change("/private-vulnerability-reporting")
        change("", {"security_and_analysis": {"secret_scanning": PUBLIC,
                                              "secret_scanning_push_protection": PUBLIC}}, "PATCH")

    # Preserve any existing rules instead of overwriting another operator's policy.
    try:
        if api("/branches/main")["protected"]:
            print("Already protected. Verify PRs, resolved threads and blocked deletion/force pushes manually.")
        else:
            change("/branches/main/protection", dict(
                required_status_checks=None, enforce_admins=True, restrictions=None,
                required_pull_request_reviews=dict(required_approving_review_count=0),
                required_conversation_resolution=True, allow_force_pushes=False, allow_deletions=False))
    except RuntimeError as err:
        errors.append(str(err))
    try:
        env = api("/environments/production")
        policy = env.get("deployment_branch_policy")
        if policy is None and env.get("protection_rules"):
            raise RuntimeError("Preserve existing production rules. Set main manually.")
        if policy is None:
            ok = change("/environments/production", {"deployment_branch_policy": {
                "protected_branches": False, "custom_branch_policies": True}})
        else:
            ok = policy.get("custom_branch_policies")
            if not ok:
                errors.append("Review existing protected-branch environment policy.")
        if ok:
            path = "/environments/production/deployment-branch-policies"
            policies = api(path)["branch_policies"] if policy or apply else []
            if not policies:
                change(path, {"name": "main", "type": "branch"}, "POST")
            elif len(policies) != 1 or policies[0]["name"] != "main" or policies[0].get("type") != "branch":
                errors.append("Review existing production branch and tag policies manually.")
    except RuntimeError as err:
        errors.append(str(err))
    if errors:
        sys.exit("Unfinished settings are listed below. Check GitHub plan and permissions.\n" + "\n".join(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Apply settings using the signed-in GitHub CLI account")
    configure(parser.parse_args().apply)
