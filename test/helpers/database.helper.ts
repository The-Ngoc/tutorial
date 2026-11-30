import { DataSource } from 'typeorm';

/**
 * Truncate all tables in the test database so every test case runs on clean state.
 */
export async function truncateDatabase(dataSource: DataSource): Promise<void> {
    const queryRunner = dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
        await queryRunner.query('SET FOREIGN_KEY_CHECKS = 0');
        for (const entity of dataSource.entityMetadatas) {
            await queryRunner.query(`TRUNCATE TABLE \`${entity.tableName}\``);
        }
    } finally {
        await queryRunner.query('SET FOREIGN_KEY_CHECKS = 1');
        await queryRunner.release();
    }
}
