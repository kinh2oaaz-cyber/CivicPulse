import enum


class UserRole(str, enum.Enum):
    citizen = "citizen"
    moderator = "moderator"
    admin = "admin"


class ReportStatus(str, enum.Enum):
    submitted = "submitted"
    under_review = "under_review"
    verified = "verified"
    in_progress = "in_progress"
    resolved = "resolved"
    rejected = "rejected"


class RelationReviewStatus(str, enum.Enum):
    pending = "pending"
    confirmed = "confirmed"
    dismissed = "dismissed"


class NotificationType(str, enum.Enum):
    report_status = "report_status"
    report_update = "report_update"
    followed_report = "followed_report"
    moderation = "moderation"
    system = "system"
