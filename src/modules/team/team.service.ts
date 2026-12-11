import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { TeamQueryDto } from './dto/team-query.dto.js';
import { TransferLeadershipDto } from './dto/transfer-leadership.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';

@Injectable()
export class TeamService {
  private readonly logger = new Logger(TeamService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listPublic(query: TeamQueryDto) {
    const search = query.query?.trim();
    const competitionId = query.competition_id?.trim();

    let compIdFilter: any = undefined;
    if (competitionId) {
      const comp = await this.prisma.competition.findFirst({
        where: {
          OR: [{ id: competitionId }, { competition_id: competitionId }],
          deleted_at: null,
        },
      });
      compIdFilter = comp ? comp.id : competitionId;
    }

    const where = {
      visibility: true,
      deleted_at: null,
      ...(compIdFilter && { competition_id: compIdFilter }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { requirement: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [total, teams] = await Promise.all([
      this.prisma.team.count({ where }),
      this.prisma.team.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy: { created_at: 'desc' },
        include: {
          competition: {
            select: {
              id: true,
              competition_id: true,
              name: true,
            },
          },
          team_roles: {
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  wallet_address: true,
                },
              },
            },
          },
          team_codes: true,
          skills_team: true,
        },
      }),
    ]);

    return {
      data: teams,
      meta: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async listPublicByCompetitionId(competitionId: string, userId?: string) {
    const rawId = String(competitionId ?? '').trim();
    if (!rawId) {
      throw new NotFoundException('Competition ID is required');
    }

    // 1. Cari data di tabel `competition` untuk mendapatkan kolom `id` primary key tabel competition
    let competition = await this.prisma.competition.findFirst({
      where: {
        OR: [{ id: rawId }, { competition_id: rawId }],
        deleted_at: null,
      },
      select: {
        id: true,
      },
      orderBy: { created_at: 'desc' },
    });

    if (!competition) {
      competition = await this.prisma.competition.findFirst({
        where: {
          OR: [{ id: rawId }, { competition_id: rawId }],
        },
        select: {
          id: true,
        },
        orderBy: { created_at: 'desc' },
      });
    }

    const competitionTableId = competition?.id || rawId;

    // 2. Query dari tabel `team` berdasarkan competition_id (kolom `id` di tabel competition)
    const teams = await this.prisma.team.findMany({
      where: {
        competition_id: competitionTableId,
        visibility: true,
        deleted_at: null,
      },
      include: {
        skills_team: true,
        team_codes: true,
        team_roles: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                email: true,
                wallet_address: true,
                institution: true,
                location: true,
              },
            },
          },
        },
        competition: true,
      },
      orderBy: {
        created_at: 'desc',
      },
    });

    // 3. Jika ada userId dari middleware authentication, query ke tabel team_role dan request_join berdasarkan team_id dan user_id
    if (userId && teams.length > 0) {
      const teamIds = teams.map((t) => t.id);

      const [userTeamRoles, userRequestJoins] = await Promise.all([
        this.prisma.teamRole.findMany({
          where: {
            team_id: { in: teamIds },
            deleted_at: null,
            OR: [
              { user_id: userId },
              {
                user: {
                  OR: [
                    { id: userId },
                    { wallet_address: { equals: userId, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          },
          select: {
            team_id: true,
          },
        }),
        this.prisma.requestJoin.findMany({
          where: {
            team_id: { in: teamIds },
            deleted_at: null,
            OR: [
              { user_id: userId },
              {
                user: {
                  OR: [
                    { id: userId },
                    { wallet_address: { equals: userId, mode: 'insensitive' } },
                  ],
                },
              },
            ],
          },
          select: {
            team_id: true,
          },
        }),
      ]);

      // Kumpulkan team_id di mana user sudah ada di team_role atau sudah ada di request_join
      const excludedTeamIds = new Set([
        ...userTeamRoles.map((r) => r.team_id),
        ...userRequestJoins.map((r) => r.team_id),
      ]);

      // Ambil data team yang usernya belum ada di tabel team_role dan belum ada di request_join berdasarkan team_id
      const availableTeams = teams.filter((team) => !excludedTeamIds.has(team.id));

      return {
        data: availableTeams,
        message: 'Teams retrieved successfully',
        errors: null,
      };
    }

    return {
      data: teams,
      message: 'Teams retrieved successfully',
      errors: null,
    };
  }

  async listAllByCompetitionId(competitionId: string, userId: string) {
    const competition = await this.prisma.competition.findFirst({
      where: {
        OR: [{ id: competitionId }, { competition_id: competitionId }],
        deleted_at: null,
      },
      include: {
        user: {
          select: { id: true },
        },
      },
    });

    if (!competition) {
      throw new NotFoundException('Competition not found');
    }

    const compOwnerUserId = competition.user?.id ?? null;

    let isOwner = false;

    if (compOwnerUserId) {
      if (compOwnerUserId.toLowerCase() === userId.toLowerCase()) {
        isOwner = true;
      }
    }

    if (!isOwner) {
      const user = await this.prisma.user?.findFirst?.({
        where: {
          OR: [
            { id: userId },
            { wallet_address: { equals: userId, mode: 'insensitive' } },
          ],
        },
      });

      if (user) {
        const dbUserIdLower = user.id.toLowerCase();
        const dbWalletLower = user.wallet_address.toLowerCase();

        if (compOwnerUserId) {
          const compUserIdLower = compOwnerUserId.toLowerCase();
          if (
            compUserIdLower === dbUserIdLower ||
            compUserIdLower === dbWalletLower
          ) {
            isOwner = true;
          }
        }

        if (!isOwner) {
          const feePaid = await this.prisma.competitionFeePaid?.findFirst?.({
            where: {
              competition_id: competition.id,
              payer: { equals: user.wallet_address, mode: 'insensitive' },
            },
          });
          if (feePaid) {
            isOwner = true;
          }
        }
      }
    }

    if (!isOwner) {
      throw new ForbiddenException(
        'Only the competition owner can view all teams',
      );
    }

    const teams = await this.prisma.team.findMany({
      where: {
        competition_id: competition.id,
        deleted_at: null,
      },
      include: {
        skills_team: true,
        team_codes: true,
        team_roles: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                email: true,
                wallet_address: true,
                institution: true,
                location: true,
              },
            },
          },
        },
        competition: true,
      },
      orderBy: {
        created_at: 'desc',
      },
    });

    if (!teams || teams.length === 0) {
      throw new NotFoundException('No teams found for this competition');
    }

    return {
      data: teams,
      message: 'All teams retrieved successfully',
      errors: null,
    };
  }

  async detail(teamId: string, userId?: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
      include: {
        competition: true,
        user: {
          select: {
            id: true,
            username: true,
            wallet_address: true,
          },
        },
        team_roles: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                wallet_address: true,
              },
            },
          },
        },
        team_codes: true,
      },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    const isMember =
      userId &&
      (team.user_id === userId ||
        team.team_roles.some((role) => role.user_id === userId));

    if (!team.visibility && !isMember) {
      throw new ForbiddenException('Private team access is restricted');
    }

    return {
      data: team,
    };
  }

  async members(teamId: string, userId?: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
      include: {
        competition: {
          include: {
            user: {
              select: { id: true },
            },
          },
        },
        team_roles: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                wallet_address: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    let isCompetitionOwner = false;

    if (userId && (team as any).competition) {
      const competition = (team as any).competition;
      const compUserId = competition.user?.id ?? null;

      if (compUserId && compUserId.toLowerCase() === userId.toLowerCase()) {
        isCompetitionOwner = true;
      }

      if (!isCompetitionOwner) {
        const user = await this.prisma.user?.findFirst?.({
          where: {
            OR: [
              { id: userId },
              { wallet_address: { equals: userId, mode: 'insensitive' } },
            ],
          },
        });

        if (user) {
          const dbUserIdLower = user.id.toLowerCase();
          const dbWalletLower = user.wallet_address.toLowerCase();

          if (compUserId) {
            const compUserIdLower = compUserId.toLowerCase();
            if (
              compUserIdLower === dbUserIdLower ||
              compUserIdLower === dbWalletLower
            ) {
              isCompetitionOwner = true;
            }
          }

          if (!isCompetitionOwner && competition.id) {
            const feePaid = await this.prisma.competitionFeePaid?.findFirst?.({
              where: {
                competition_id: competition.id,
                payer: { equals: user.wallet_address, mode: 'insensitive' },
              },
            });
            if (feePaid) {
              isCompetitionOwner = true;
            }
          }
        }
      }
    }

    if (!isCompetitionOwner) {
      if (userId) {
        const pendingRequest = await this.prisma.requestJoin.findFirst({
          where: {
            team_id: team.id,
            user_id: userId,
            status: 'pending',
            deleted_at: null,
          },
        });

        if (pendingRequest) {
          throw new ForbiddenException('Your join request is still pending');
        }
      }

      const isMember =
        userId &&
        (team.user_id === userId ||
          (team as any).team_roles?.some((role: any) => role.user_id === userId));

      if (!isMember) {
        throw new NotFoundException('Team not found');
      }
    }

    return {
      data: (team as any).team_roles,
    };
  }

  /**
   * Retrieves competition details along with team, team_roles, and team_codes relations by Team ID.
   */
  async getCompetitionByTeamId(teamId: string, userId?: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
      include: {
        competition: {
          include: {
            category: true,
            prize_winners: {
              where: {
                deleted_at: null,
              },
              include: {
                winner: {
                  include: {
                    user: {
                      select: {
                        id: true,
                        wallet_address: true,
                        username: true,
                        email: true,
                        location: true,
                        institution: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
        team_roles: {
          include: {
            user: {
              select: {
                id: true,
                wallet_address: true,
                username: true,
                email: true,
                location: true,
                institution: true,
              },
            },
          },
        },
        team_codes: true,
      },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    const isMember =
      Boolean(userId) &&
      (team.user_id === userId ||
        team.team_roles.some((role) => role.user_id === userId));

    if (!team.visibility && !isMember) {
      throw new NotFoundException('Team not found');
    }

    if (!team.competition) {
      throw new NotFoundException(
        'Competition associated with this team was not found',
      );
    }

    return {
      data: {
        competition: {
          id: team.competition.id,
          competition_id: team.competition.competition_id,
          name: team.competition.name,
          title: team.competition.name,
          description: team.competition.description,
          requirement: team.competition.requirement,
          category: team.competition.category?.title ?? null,
          category_id: team.competition.category_id,
          formation: team.competition.formation,
          format: team.competition.format,
          registration_window: team.competition.registration_window,
          competition_window: team.competition.competition_window,
          submission_deadline: team.competition.submission_deadline,
          judging_review: team.competition.judging_review,
          result_announcement: team.competition.result_announcement,
          pirze_certificate_claim: team.competition.pirze_certificate_claim,
          guidebook_cid: team.competition.guidebook_cid,
          certificate_cid: team.competition.certificate_cid,
          created_at: team.competition.created_at,
          updated_at: team.competition.updated_at,
          prize_winners: (team.competition as any).prize_winners ?? [],
        },
        team: {
          id: team.id,
          name: team.name,
          description: team.requirement || (team as any).description,
          visibility: team.visibility,
          competition_id: team.competition_id,
          user_id: team.user_id,
          created_at: team.created_at,
          updated_at: team.updated_at,
        },
        team_roles: team.team_roles,
        team_codes: team.team_codes,
      },
      message: 'Competition details by team ID retrieved successfully',
      errors: null,
    };
  }

  async createInvite(teamId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, user_id: userId, deleted_at: null },
    });

    if (!team) {
      throw new ForbiddenException(
        'Only the team leader can generate invite codes',
      );
    }

    const codeStr = `COBALT-${randomBytes(5).toString('hex').toUpperCase()}`;
    const code = await this.prisma.teamCode.create({
      data: {
        team_id: team.id,
        code: codeStr,
      },
    });

    return { data: code };
  }

  async acceptInvite(teamId: string, inviteId: string, userId: string) {
    const code = await this.prisma.teamCode.findFirst({
      where: {
        OR: [{ id: inviteId }, { code: inviteId }],
        team_id: teamId,
        is_used: false,
      },
      include: { team: true },
    });

    if (!code || !code.team) {
      throw new NotFoundException('Invalid or used invite code');
    }

    const existingRole = await this.prisma.teamRole.findFirst({
      where: { team_id: code.team.id, user_id: userId },
    });

    if (existingRole) {
      throw new BadRequestException('You are already a member of this team');
    }

    await this.prisma.teamCode.update({
      where: { id: code.id },
      data: { is_used: true },
    });

    const role = await this.prisma.teamRole.create({
      data: {
        team_id: code.team.id,
        user_id: userId,
        competition_id: code.team.competition_id,
        role: 'MEMBER',
      },
    });

    return { data: role, message: 'Successfully joined team' };
  }

  async requestJoin(teamId: string, userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
      include: {
        skills: {
          where: { deleted_at: null },
        },
        skill_description: true,
      },
    });
    if (!user) {
      throw new ForbiddenException('User not found or profile incomplete');
    }

    const hasBasicProfile =
      typeof user.username === 'string' &&
      user.username.trim() !== '' &&
      typeof user.email === 'string' &&
      user.email.trim() !== '' &&
      typeof user.location === 'string' &&
      user.location.trim() !== '' &&
      typeof user.institution === 'string' &&
      user.institution.trim() !== '';

    const hasSkills =
      Array.isArray(user.skills) &&
      user.skills.some(
        (s: any) =>
          s &&
          s.deleted_at == null &&
          typeof s.skill_name === 'string' &&
          s.skill_name.trim() !== '',
      );

    const hasSkillDescription =
      user.skill_description &&
      user.skill_description.deleted_at == null &&
      typeof user.skill_description.description === 'string' &&
      user.skill_description.description.trim() !== '';

    if (!hasBasicProfile || !hasSkills || !hasSkillDescription) {
      throw new ForbiddenException(
        'silahkan update profile: username, email, location, institution, skills, dan skill description harus diisi',
      );
    }

    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    const existingRole = await this.prisma.teamRole.findFirst({
      where: { team_id: team.id, user_id: userId },
    });

    if (existingRole) {
      throw new ConflictException('You are already a member of this team');
    }

    const existingRequest = await this.prisma.requestJoin.findFirst({
      where: { team_id: team.id, user_id: userId },
    });

    if (
      existingRequest &&
      existingRequest.status === 'pending' &&
      !existingRequest.deleted_at
    ) {
      throw new ConflictException(
        'You already have a pending join request for this team',
      );
    }

    const request = existingRequest
      ? await this.prisma.requestJoin.update({
          where: { id: existingRequest.id },
          data: { status: 'pending', deleted_at: null },
        })
      : await this.prisma.requestJoin.create({
          data: { team_id: team.id, user_id: userId, status: 'pending' },
        });

    return {
      data: request,
      message: 'Join request submitted successfully',
      errors: null,
    };
  }

  async listRequestJoins(teamId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id !== userId) {
      throw new ForbiddenException(
        'Only the team leader can view join requests',
      );
    }

    const requests = await this.prisma.requestJoin.findMany({
      where: { team_id: team.id, deleted_at: null },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
            wallet_address: true,
            institution: true,
            location: true,
            skill_description: true,
            social_media: true,
            skills: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    return {
      data: requests,
      message: 'Join requests retrieved successfully',
      errors: null,
    };
  }

  async acceptRequestJoin(teamId: string, requestId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id !== userId) {
      throw new ForbiddenException(
        'Only the team leader can accept join requests',
      );
    }

    const request = await this.prisma.requestJoin.findFirst({
      where: { id: requestId, team_id: team.id, deleted_at: null },
    });

    if (!request) {
      throw new NotFoundException('Join request not found');
    }

    if (request.status !== 'pending') {
      throw new BadRequestException('Join request has already been processed');
    }

    const existingRole = await this.prisma.teamRole.findFirst({
      where: { team_id: team.id, user_id: request.user_id },
    });

    if (existingRole) {
      throw new BadRequestException('User is already a member of this team');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedRequest = await tx.requestJoin.update({
        where: { id: request.id },
        data: { status: 'accepted' },
      });

      const role = await tx.teamRole.create({
        data: {
          team_id: team.id,
          user_id: request.user_id,
          role: 'MEMBER',
        },
      });

      return { request: updatedRequest, role };
    });

    return {
      data: result,
      message: 'Join request accepted successfully',
      errors: null,
    };
  }

  async rejectRequestJoin(teamId: string, requestId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id !== userId) {
      throw new ForbiddenException(
        'Only the team leader can reject join requests',
      );
    }

    const request = await this.prisma.requestJoin.findFirst({
      where: { id: requestId, team_id: team.id, deleted_at: null },
    });

    if (!request) {
      throw new NotFoundException('Join request not found');
    }

    if (request.status !== 'pending') {
      throw new BadRequestException('Join request has already been processed');
    }

    const updatedRequest = await this.prisma.requestJoin.update({
      where: { id: request.id },
      data: { status: 'rejected' },
    });

    return {
      data: updatedRequest,
      message: 'Join request rejected successfully',
      errors: null,
    };
  }

  async create(id: string, userId: string, dto: CreateTeamDto) {
    const competition = await this.prisma.competition.findFirst({
      where: {
        OR: [{ id }, { competition_id: id }],
        deleted_at: null,
      },
    });

    if (!competition) {
      throw new NotFoundException('Competition not found');
    }

    const isPublic = Boolean(dto.visibility);
    const isPrivate = !isPublic;
    const teamCodeStr = isPrivate
      ? `COBALT-${randomBytes(5).toString('hex').toUpperCase()}`
      : null;

    const teamName =
      dto.name && dto.name.trim()
        ? dto.name.trim()
        : `Team ${randomBytes(3).toString('hex').toUpperCase()}`;

    const team = await this.prisma.team.create({
      data: {
        name: teamName,
        visibility: isPublic,
        requirement: dto.requirement ? dto.requirement.trim() : ((dto as any).description ? (dto as any).description.trim() : ''),
        competition_id: competition.id,
        user_id: userId,
        skills_team: {
          create:
            dto.skills_team
              ?.map((s) => (typeof s === 'string' ? s.trim() : ''))
              .filter((name) => name.length > 0)
              .map((name) => ({ name })) ?? [],
        },
        requirements_team: {
          create: {
            requirement: dto.requirement ? dto.requirement.trim() : ((dto as any).description ? (dto as any).description.trim() : ''),
          },
        },
        ...(isPrivate && teamCodeStr
          ? {
              team_codes: {
                create: [
                  {
                    code: teamCodeStr,
                  },
                ],
              },
            }
          : {}),
        team_roles: {
          create: [
            {
              user_id: userId,
              role: 'LEAD',
            },
          ],
        },
      },
      include: {
        skills_team: true,
        requirements_team: true,
        team_codes: true,
        team_roles: true,
      },
    });

    return {
      data: team,
      message: 'Team created successfully',
    };
  }

  async leaveTeam(teamId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id === userId) {
      throw new BadRequestException(
        'Leader cannot leave the team without transferring leadership first',
      );
    }

    await this.prisma.teamRole.deleteMany({
      where: { team_id: teamId, user_id: userId },
    });

    return { message: 'Successfully left the team' };
  }

  async removeMember(teamId: string, memberId: string, userId: string) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id !== userId) {
      throw new ForbiddenException(
        'Only the team leader can remove members from the team',
      );
    }

    if (memberId === userId) {
      throw new BadRequestException(
        'Leader cannot remove themselves from the team. Transfer leadership first or delete team',
      );
    }

    const memberRole = await this.prisma.teamRole.findFirst({
      where: { team_id: teamId, user_id: memberId },
    });

    if (!memberRole) {
      throw new NotFoundException('Member not found in team');
    }

    await this.prisma.teamRole.deleteMany({
      where: { team_id: teamId, user_id: memberId },
    });

    return { message: 'Member removed successfully' };
  }

  async transferLeadership(
    teamId: string,
    userId: string,
    dto: TransferLeadershipDto,
  ) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, user_id: userId, deleted_at: null },
    });

    if (!team) {
      throw new ForbiddenException(
        'Only current team leader can transfer leadership',
      );
    }

    const newLeaderRole = await this.prisma.teamRole.findFirst({
      where: { team_id: teamId, user_id: dto.new_leader_id },
    });

    if (!newLeaderRole) {
      throw new BadRequestException('New leader must be a member of the team');
    }

    await this.prisma.$transaction([
      this.prisma.team.update({
        where: { id: teamId },
        data: { user_id: dto.new_leader_id },
      }),
      this.prisma.teamRole.updateMany({
        where: { team_id: teamId, user_id: userId },
        data: { role: 'MEMBER' },
      }),
      this.prisma.teamRole.updateMany({
        where: { team_id: teamId, user_id: dto.new_leader_id },
        data: { role: 'LEAD' },
      }),
    ]);

    return { message: 'Leadership transferred successfully' };
  }

  async update(teamId: string, userId: string, dto: UpdateTeamDto) {
    const team = await this.prisma.team.findFirst({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new NotFoundException('Team not found');
    }

    if (team.user_id !== userId) {
      throw new ForbiddenException(
        'Only the team leader can update team details',
      );
    }

    if (dto.name !== undefined) {
      const trimmedName = dto.name.trim();
      if (!trimmedName) {
        throw new BadRequestException('Team name cannot be empty');
      }
    }

    const updatedTeam = await this.prisma.$transaction(async (tx) => {
      if (dto.skills_team !== undefined) {
        await tx.skillsTeam.deleteMany({
          where: { team_id: teamId },
        });

        const skills = dto.skills_team
          .map((s) => (typeof s === 'string' ? s.trim() : ''))
          .filter((name) => name.length > 0);

        if (skills.length > 0) {
          await tx.skillsTeam.createMany({
            data: skills.map((name) => ({
              team_id: teamId,
              name,
            })),
          });
        }
      }

      const reqVal = dto.requirement ?? (dto as any).description;
      if (reqVal !== undefined) {
        const requirement = reqVal.trim();
        await tx.requirementsTeam.upsert({
          where: { team_id: teamId },
          create: { team_id: teamId, requirement },
          update: { requirement },
        });
      }

      return tx.team.update({
        where: { id: teamId },
        data: {
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.visibility !== undefined && { visibility: dto.visibility }),
          ...(reqVal !== undefined && {
            requirement: reqVal.trim(),
          }),
        },
        include: {
          skills_team: true,
          requirements_team: true,
          team_codes: true,
          team_roles: {
            include: {
              user: {
                select: {
                  id: true,
                  username: true,
                  email: true,
                  wallet_address: true,
                },
              },
            },
          },
        },
      });
    });

    return {
      data: updatedTeam,
      message: 'Team updated successfully',
    };
  }
}
