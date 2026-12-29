import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomersModule } from './customers/customers.module';
import { dataSourceOptions } from './database/data-source';
import { AccessModule } from './modules/access/access.module';
import { ActivityModule } from './modules/activity/activity.module';
import { AuthModule } from './modules/auth/auth.module';
import { SessionsModule } from './modules/auth/sessions.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { LeadsModule } from './modules/leads/leads.module';
import { OrgModule } from './modules/org/org.module';
import { RolesModule } from './modules/roles/roles.module';
import { SalesModule } from './modules/sales/sales.module';
import { SitesModule } from './modules/sites/sites.module';
import { UsersModule } from './modules/users/users.module';
import { PropertiesModule } from './properties/properties.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...dataSourceOptions(), entities: undefined, autoLoadEntities: true }),
    }),
    // Users and access
    ActivityModule,
    SessionsModule,
    AccessModule,
    AuthModule,
    CompaniesModule,
    RolesModule,
    OrgModule,
    UsersModule,
    // Sales records
    PropertiesModule,
    CustomersModule,
    SitesModule,
    LeadsModule,
    SalesModule,
  ],
})
export class AppModule {}
