import { config } from 'dotenv';
import * as path from 'path';
import { DataSource, DataSourceOptions } from 'typeorm';

const isTest = process.env.NODE_ENV === 'test';
const envFile = isTest ? '.env.test' : '.env';
config({ path: envFile });

export const dataSourceOptions: DataSourceOptions = {
    type: 'mysql',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    username: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_DATABASE || 'medium',
    entities: isTest ? [] : [path.join(__dirname, '..', '**', '*.entity{.ts,.js}')],
    migrations: isTest ? [] : [path.join(__dirname, 'migrations', '*{.ts,.js}')],
    synchronize: isTest,
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;