from django.db import migrations, models
import django.core.validators


class Migration(migrations.Migration):

    dependencies = [
        ('membership', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='member',
            name='name',
            field=models.CharField(
                max_length=50,
                validators=[
                    django.core.validators.RegexValidator(
                        message='Name must contain only letters, dots, and spaces.',
                        regex='^[A-Za-z. ]+$',
                    )
                ],
            ),
        ),
    ]
