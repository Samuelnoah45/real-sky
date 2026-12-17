import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSession } from './session.entity';
import { TokensService } from './tokens.service';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([UserSession]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters');
        return { secret };
      },
    }),
  ],
  providers: [TokensService],
  exports: [TokensService, JwtModule],
})
export class SessionsModule {}
