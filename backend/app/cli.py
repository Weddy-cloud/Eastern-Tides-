"""Operator commands. Run from `backend/` (or inside the API container):

    python -m app.cli set-role lecturer@uni.edu lecturer     # or a Clerk ID: user_2abc...
    python -m app.cli users --role lecturer
    python -m app.cli seed --owner lecturer@uni.edu
    python -m app.cli seed-pdfs ./seed-pdfs

The CLI uses the same `.env` as the API.
"""

import argparse
import asyncio
import sys
from pathlib import Path

from bson import ObjectId

from app.core.logging import configure_logging
from app.database import close_db, connect_db, ensure_indexes, get_database
from app.seed.catalog import find_courses
from app.seed.runner import seed_courses, write_pdfs
from app.services.role_service import ROLES, RoleChangeError, change_role
from app.utils.helpers import full_name, safe_regex


async def _find_user(db, ident: str) -> dict | None:
    """Find a user by email, Clerk user ID (`user_...`) or MongoDB ObjectId."""
    ident = ident.strip()
    if ObjectId.is_valid(ident):
        return await db.users.find_one({"_id": ObjectId(ident)})
    if ident.startswith("user_"):
        return await db.users.find_one({"clerk_id": ident})
    return await db.users.find_one({"email": {"$regex": f"^{safe_regex(ident, 320)}$", "$options": "i"}})


async def cmd_set_role(db, args) -> int:
    user = await _find_user(db, args.email)
    if not user:
        print(f"No user matches {args.email}. They must sign in to the app once before their role can be set.")
        return 1
    try:
        updated = await change_role(db, user, args.role, actor=None, source="cli")
    except RoleChangeError as e:
        print(f"Not changed: {e}")
        return 1
    synced = updated.get("clerk_role_synced") == args.role
    print(f"{updated.get('email')}: {user.get('role')} -> {updated['role']}")
    print(
        "Clerk public_metadata.role updated."
        if synced
        else "Clerk not updated now (it will sync automatically on the user's next request)."
    )
    return 0


async def cmd_users(db, args) -> int:
    query = {"role": args.role} if args.role else {}
    users = await db.users.find(query).sort("created_at", 1).to_list(length=args.limit)
    for u in users:
        print(f"{u.get('role', ''):9} {u.get('email') or '(no email)':40} {u.get('clerk_id', ''):34} {full_name(u)}")
    print(f"{len(users)} user(s)")
    return 0


async def cmd_seed(db, args) -> int:
    courses = find_courses(args.course)
    if args.owner:
        owner = await _find_user(db, args.owner)
        if not owner:
            print(f"No user matches {args.owner}. Sign in to the app once first.")
            return 1
        if owner.get("role") not in ("lecturer", "admin"):
            if not args.promote:
                print(f"{args.owner} is a {owner.get('role')}. Pass --promote to make them a lecturer, or choose a lecturer.")
                return 1
            owner = await change_role(db, owner, "lecturer", actor=None, source="cli-seed")
            print(f"Promoted {args.owner} to lecturer.")
    else:
        owner = await db.users.find_one({"role": "admin"}, sort=[("created_at", 1)])
        if not owner:
            print("No admin found. Pass --owner <lecturer email> to choose who owns the seeded courses.")
            return 1
        print(f"No --owner given; seeded courses will belong to admin {owner.get('email')}.")

    await ensure_indexes(db)
    report = await seed_courses(db, owner, courses, index=not args.no_index)
    print()
    print(f"Courses created: {', '.join(report.courses_created) or 'none'}")
    print(f"Courses already present: {', '.join(report.courses_existing) or 'none'}")
    print(
        f"Materials: {report.materials_created} uploaded, {report.materials_skipped} already present, "
        f"{report.materials_reindexed} re-indexed, structured content built for {report.content_built}"
    )
    if report.failed:
        print("Failed:")
        for f in report.failed:
            print(f"  - {f}")
        return 2
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.cli", description="Eastern Tides operator commands")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("set-role", help="Change a user's role (also mirrors it to Clerk)")
    p.add_argument("email", metavar="user", help="Email, Clerk user ID (user_...) or database ID")
    p.add_argument("role", choices=ROLES)

    p = sub.add_parser("users", help="List users")
    p.add_argument("--role", choices=ROLES)
    p.add_argument("--limit", type=int, default=200)

    p = sub.add_parser("seed", help="Create the sample courses and upload + index their materials")
    p.add_argument("--owner", help="Email, Clerk ID or database ID of the owning lecturer (default: first admin)")
    p.add_argument("--promote", action="store_true", help="Promote --owner to lecturer if they are a student")
    p.add_argument("--course", action="append", help="Only seed this course code (repeatable), e.g. 'DNET 101'")
    p.add_argument("--no-index", action="store_true", help="Upload only; the API indexes queued materials on start-up")

    p = sub.add_parser("seed-pdfs", help="Write the seed course PDFs to a folder (no database or uploads)")
    p.add_argument("out_dir", type=Path)
    p.add_argument("--course", action="append")
    return parser


async def _run(args) -> int:
    if args.command == "seed-pdfs":
        paths = write_pdfs(find_courses(args.course), args.out_dir)
        for path in paths:
            print(path)
        return 0
    await connect_db()
    try:
        db = get_database()
        handler = {"set-role": cmd_set_role, "users": cmd_users, "seed": cmd_seed}[args.command]
        return await handler(db, args)
    finally:
        await close_db()


def main(argv: list[str] | None = None) -> int:
    configure_logging("WARNING", False)
    args = build_parser().parse_args(argv)
    try:
        return asyncio.run(_run(args))
    except ValueError as e:
        print(e)
        return 1


if __name__ == "__main__":
    sys.exit(main())
