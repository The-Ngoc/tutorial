import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { Article } from '../../src/articles/entities/article.entity';
import { Comment } from '../../src/comments/entities/comment.entity';
import { Follow } from '../../src/users/entities/follow.entity';
import { User } from '../../src/users/entities/user.entity';

let sequence = 0;
function nextSeq(): number {
    sequence += 1;
    return sequence;
}

export async function createFakeUser(
    dataSource: DataSource,
    overrides: Partial<User> = {},
): Promise<User> {
    const seq = nextSeq();
    const userRepo = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash(overrides.password ?? 'Password123!', 10);

    const user = userRepo.create({
        email: overrides.email ?? `user${seq}@example.com`,
        username: overrides.username ?? `user${seq}`,
        password: passwordHash,
        bio: overrides.bio ?? `Bio for user ${seq}`,
        image: overrides.image ?? `https://example.com/avatar${seq}.png`,
    });

    return userRepo.save(user);
}

export function generateJwtToken(jwtService: JwtService, user: User): string {
    return jwtService.sign({ sub: user.id, email: user.email });
}

export async function createFakeArticle(
    dataSource: DataSource,
    author: User,
    overrides: Partial<Article> = {},
): Promise<Article> {
    const seq = nextSeq();
    const articleRepo = dataSource.getRepository(Article);

    const article = articleRepo.create({
        slug: overrides.slug ?? `test-article-${seq}`,
        title: overrides.title ?? `Test Article ${seq}`,
        description: overrides.description ?? `Description ${seq}`,
        body: overrides.body ?? `Article body ${seq}`,
        author,
        authorId: author.id,
    });

    return articleRepo.save(article);
}

export async function createFakeComment(
    dataSource: DataSource,
    article: Article,
    author: User,
    overrides: Partial<Comment> = {},
): Promise<Comment> {
    const seq = nextSeq();
    const commentRepo = dataSource.getRepository(Comment);

    const comment = commentRepo.create({
        body: overrides.body ?? `Test comment ${seq}`,
        article,
        articleId: article.id,
        author,
        authorId: author.id,
    });

    return commentRepo.save(comment);
}

export async function createFakeFollow(
    dataSource: DataSource,
    followerId: number,
    followingId: number,
): Promise<Follow> {
    const followRepo = dataSource.getRepository(Follow);
    const follow = followRepo.create({
        followerId,
        followingId,
    });

    return followRepo.save(follow);
}
