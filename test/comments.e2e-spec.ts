import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Comment } from '../src/comments/entities/comment.entity';
import { truncateDatabase } from './helpers/database.helper';
import {
    createFakeArticle,
    createFakeComment,
    createFakeFollow,
    createFakeUser,
    generateJwtToken,
} from './helpers/factory.helper';

describe('CommentsController (e2e - C2)', () => {
    let app: INestApplication<App>;
    let dataSource: DataSource;
    let jwtService: JwtService;

    beforeAll(async () => {
        const moduleFixture: TestingModule = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(
            new ValidationPipe({
                whitelist: true,
                transform: true,
            }),
        );

        await app.init();

        dataSource = app.get(DataSource);
        jwtService = app.get(JwtService);
    });

    afterEach(async () => {
        await truncateDatabase(dataSource);
    });

    afterAll(async () => {
        if (app) {
            await app.close();
        }
    });

    describe('POST /api/articles/:slug/comments', () => {
        it('should return 201 and create a comment when authenticated and article exists', async () => {
            const author = await createFakeUser(dataSource, {
                username: 'commenter',
                bio: 'Tester bio',
                image: 'https://example.com/avatar.png',
            });
            const article = await createFakeArticle(dataSource, author, {
                slug: 'my-first-article',
            });
            const token = generateJwtToken(jwtService, author);

            const res = await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .set('Authorization', `Bearer ${token}`)
                .send({ comment: { body: 'His name was my name too.' } })
                .expect(201);

            expect(res.body).toEqual({
                comment: {
                    id: expect.any(Number),
                    createdAt: expect.any(String),
                    updatedAt: expect.any(String),
                    body: 'His name was my name too.',
                    author: {
                        username: 'commenter',
                        bio: 'Tester bio',
                        image: 'https://example.com/avatar.png',
                        following: false,
                    },
                },
            });

            const saved = await dataSource.getRepository(Comment).findOne({
                where: { id: res.body.comment.id },
            });
            expect(saved).not.toBeNull();
            expect(saved?.body).toBe('His name was my name too.');
            expect(saved?.articleId).toBe(article.id);
            expect(saved?.authorId).toBe(author.id);
        });

        it('should return 401 when unauthenticated', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);

            await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .send({ comment: { body: 'Unauthorized comment' } })
                .expect(401);
        });

        it('should return 401 when JWT token is invalid', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);

            await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .set('Authorization', 'Bearer invalid.jwt.token')
                .send({ comment: { body: 'Invalid token comment' } })
                .expect(401);
        });

        it('should return 401 when JWT token has been revoked (logged out)', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .post('/api/users/logout')
                .set('Authorization', `Bearer ${token}`)
                .expect(200);

            await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .set('Authorization', `Bearer ${token}`)
                .send({ comment: { body: 'Revoked token comment' } })
                .expect(401);
        });

        it('should return 400 when comment body is empty', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .set('Authorization', `Bearer ${token}`)
                .send({ comment: { body: '' } })
                .expect(400);
        });

        it('should return 400 when comment object is missing', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .post(`/api/articles/${article.slug}/comments`)
                .set('Authorization', `Bearer ${token}`)
                .send({})
                .expect(400);
        });

        it('should return 404 when article does not exist', async () => {
            const user = await createFakeUser(dataSource);
            const token = generateJwtToken(jwtService, user);

            await request(app.getHttpServer())
                .post('/api/articles/non-existent-slug/comments')
                .set('Authorization', `Bearer ${token}`)
                .send({ comment: { body: 'Comment on missing article' } })
                .expect(404);
        });
    });

    describe('GET /api/articles/:slug/comments', () => {
        it('should return 200 with empty comments array when article has no comments', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);

            const res = await request(app.getHttpServer())
                .get(`/api/articles/${article.slug}/comments`)
                .expect(200);

            expect(res.body).toEqual({ comments: [] });
        });

        it('should return 200 with comments and following=false when unauthenticated', async () => {
            const author = await createFakeUser(dataSource, { username: 'jake' });
            const article = await createFakeArticle(dataSource, author);
            await createFakeComment(dataSource, article, author, {
                body: 'It takes a Jacobian',
            });

            const res = await request(app.getHttpServer())
                .get(`/api/articles/${article.slug}/comments`)
                .expect(200);

            expect(res.body.comments).toHaveLength(1);
            expect(res.body.comments[0]).toMatchObject({
                body: 'It takes a Jacobian',
                author: {
                    username: 'jake',
                    following: false,
                },
            });
        });

        it('should return 200 with following=true for followed author and following=false for unfollowed author when authenticated', async () => {
            const viewer = await createFakeUser(dataSource, { username: 'viewer' });
            const followedAuthor = await createFakeUser(dataSource, { username: 'followed' });
            const unfollowedAuthor = await createFakeUser(dataSource, { username: 'unfollowed' });

            const article = await createFakeArticle(dataSource, followedAuthor);
            await createFakeFollow(dataSource, viewer.id, followedAuthor.id);

            await createFakeComment(dataSource, article, followedAuthor, {
                body: 'Comment from followed author',
            });
            await createFakeComment(dataSource, article, unfollowedAuthor, {
                body: 'Comment from unfollowed author',
            });

            const token = generateJwtToken(jwtService, viewer);

            const res = await request(app.getHttpServer())
                .get(`/api/articles/${article.slug}/comments`)
                .set('Authorization', `Bearer ${token}`)
                .expect(200);

            expect(res.body.comments).toHaveLength(2);

            const byFollowed = res.body.comments.find(
                (c: { author: { username: string } }) => c.author.username === 'followed',
            );
            const byUnfollowed = res.body.comments.find(
                (c: { author: { username: string } }) => c.author.username === 'unfollowed',
            );

            expect(byFollowed.author.following).toBe(true);
            expect(byUnfollowed.author.following).toBe(false);
        });

        it('should return 404 when article does not exist', async () => {
            await request(app.getHttpServer())
                .get('/api/articles/missing-article/comments')
                .expect(404);
        });
    });

    describe('DELETE /api/articles/:slug/comments/:id', () => {
        it('should return 204 and delete the comment when authenticated as comment author', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const comment = await createFakeComment(dataSource, article, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article.slug}/comments/${comment.id}`)
                .set('Authorization', `Bearer ${token}`)
                .expect(204);

            const deleted = await dataSource.getRepository(Comment).findOne({
                where: { id: comment.id },
            });
            expect(deleted).toBeNull();
        });

        it('should return 401 when unauthenticated', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const comment = await createFakeComment(dataSource, article, author);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article.slug}/comments/${comment.id}`)
                .expect(401);
        });

        it('should return 400 when comment id is not a valid integer', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article.slug}/comments/not-a-number`)
                .set('Authorization', `Bearer ${token}`)
                .expect(400);
        });

        it('should return 404 when article does not exist', async () => {
            const author = await createFakeUser(dataSource);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .delete('/api/articles/non-existent-article/comments/1')
                .set('Authorization', `Bearer ${token}`)
                .expect(404);
        });

        it('should return 404 when comment does not exist', async () => {
            const author = await createFakeUser(dataSource);
            const article = await createFakeArticle(dataSource, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article.slug}/comments/99999`)
                .set('Authorization', `Bearer ${token}`)
                .expect(404);
        });

        it('should return 404 when comment belongs to a different article', async () => {
            const author = await createFakeUser(dataSource);
            const article1 = await createFakeArticle(dataSource, author, { slug: 'article-1' });
            const article2 = await createFakeArticle(dataSource, author, { slug: 'article-2' });
            const commentOnArticle2 = await createFakeComment(dataSource, article2, author);
            const token = generateJwtToken(jwtService, author);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article1.slug}/comments/${commentOnArticle2.id}`)
                .set('Authorization', `Bearer ${token}`)
                .expect(404);
        });

        it('should return 403 when user is not the author of the comment', async () => {
            const author = await createFakeUser(dataSource, { username: 'author' });
            const otherUser = await createFakeUser(dataSource, { username: 'other' });
            const article = await createFakeArticle(dataSource, author);
            const comment = await createFakeComment(dataSource, article, author);
            const otherToken = generateJwtToken(jwtService, otherUser);

            await request(app.getHttpServer())
                .delete(`/api/articles/${article.slug}/comments/${comment.id}`)
                .set('Authorization', `Bearer ${otherToken}`)
                .expect(403);

            const stillExists = await dataSource.getRepository(Comment).findOne({
                where: { id: comment.id },
            });
            expect(stillExists).not.toBeNull();
        });
    });
});
