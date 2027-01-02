import type { Request, Response } from 'express';
import { sendSuccess } from '../../common/http-response.js';
import { getProfileActor } from '../users/users.middleware.js';
import { parseTargetUserId } from '../users/users.validation.js';
import type { FeedService } from './feed.service.js';

export class FeedController {
  constructor(private readonly service: FeedService) {}

  public listActivities = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const activities = await this.service.listActivities(actor, targetUserId);
    sendSuccess(res, { activities }, 200);
  };

  public listNotifications = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const notifications = await this.service.listNotifications(actor, targetUserId);
    sendSuccess(res, { notifications }, 200);
  };

  public markNotificationRead = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const notificationId = String(req.params.id || '');
    const notifications = await this.service.markNotificationRead(
      actor,
      notificationId,
      targetUserId
    );
    sendSuccess(res, { notifications }, 200);
  };

  public markAllNotificationsRead = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const notifications = await this.service.markAllNotificationsRead(actor, targetUserId);
    sendSuccess(res, { notifications }, 200);
  };

  public resetFeed = async (req: Request, res: Response): Promise<void> => {
    const actor = getProfileActor(res);
    const targetUserId = parseTargetUserId(req.query.userId);
    const result = await this.service.resetWorkspaceFeed(actor, targetUserId);
    sendSuccess(res, result, 200);
  };
}
